import asyncio
import json
import logging
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError as SchemaError
from nats.aio.client import Client
from nats.aio.msg import Msg
from nats.errors import Error as NatsError
from nats.errors import TimeoutError as NatsTimeout
from nats.js.api import AckPolicy, ConsumerConfig
from nats.js.client import JetStreamContext
from opentelemetry import propagate, trace
from pydantic import ValidationError
from referencing import Registry, Resource
from sqlalchemy.exc import SQLAlchemyError

from app.core.telemetry import request_id
from app.domain.memory import ReviewEvent
from app.infra.store import DURABLE, MemoryStore

SUBJECT = "evt.session.answer.graded"
RETRIES = (1, 5, 30, 120, 600)
MAX_DELIVERIES = len(RETRIES) + 1
DLQ_SUBJECT = f"dlq.{DURABLE}"
log = logging.getLogger(__name__)


def event_schema() -> Draft202012Validator:
    root = Path(__file__).resolve().parents[1] / "schemas"
    envelope = json.loads((root / "envelope.schema.json").read_text(encoding="utf-8"))
    schema = json.loads((root / "session.answer.graded.v1.schema.json").read_text(encoding="utf-8"))
    registry = Registry().with_resource("envelope.schema.json", Resource.from_contents(envelope))
    return Draft202012Validator(
        schema, registry=registry, format_checker=Draft202012Validator.FORMAT_CHECKER
    )


@dataclass(frozen=True, slots=True)
class Delivery:
    message: Msg
    event: ReviewEvent | None


class GradedConsumer:
    def __init__(self, url: str, store: MemoryStore, tracer: trace.Tracer) -> None:
        self.url = url
        self.store = store
        self.schema = event_schema()
        self.tracer = tracer
        self.client: Client | None = None
        self.bound = False
        self.next_cleanup = 0.0

    @property
    def ready(self) -> bool:
        return self.bound and self.client is not None and bool(self.client.is_connected)

    def _decode(self, message: Msg) -> Delivery:
        try:
            value = json.loads(message.data)
            self.schema.validate(value)
            event = ReviewEvent.model_validate(value)
            if len({item.key for item in event.items}) != len(event.items):
                raise ValueError("Duplicate review item")
        except (ValueError, ValidationError, SchemaError):
            return Delivery(message, None)
        return Delivery(message, event)

    async def run(self) -> None:
        while True:
            client = Client()
            self.client = client
            try:
                await client.connect(
                    self.url,
                    name=DURABLE,
                    connect_timeout=2,
                    reconnect_time_wait=1,
                    max_reconnect_attempts=5,
                )
                stream = client.jetstream(timeout=2)
                await stream.stream_info("DLQ")
                pull = await stream.pull_subscribe(
                    SUBJECT,
                    durable=DURABLE,
                    stream="EVENTS",
                    config=ConsumerConfig(
                        durable_name=DURABLE,
                        filter_subject=SUBJECT,
                        ack_policy=AckPolicy.EXPLICIT,
                        ack_wait=30,
                        max_deliver=MAX_DELIVERIES,
                    ),
                )
                self.bound = True
                log.info("JetStream consumer bound")
                await self._consume(pull, stream)
            except (NatsError, OSError, TimeoutError) as exc:
                log.warning("Learner consumer reconnecting after %s", type(exc).__name__)
            finally:
                self.bound = False
                self.client = None
                if not client.is_closed:
                    await client.close()
            await asyncio.sleep(1)

    async def _consume(
        self,
        pull: JetStreamContext.PullSubscription,
        stream: JetStreamContext,
    ) -> None:
        clock = asyncio.get_running_loop()
        while True:
            if clock.time() >= self.next_cleanup:
                try:
                    await self.store.prune_events()
                    self.next_cleanup = clock.time() + 3600
                except (SQLAlchemyError, OSError, TimeoutError) as exc:
                    self.next_cleanup = clock.time() + 60
                    log.warning("Processed event cleanup deferred after %s", type(exc).__name__)
            try:
                batch = await pull.fetch(batch=50, timeout=1)
            except (TimeoutError, NatsTimeout):
                continue
            decoded = await asyncio.to_thread(list, map(self._decode, batch))
            valid = sorted((item for item in decoded if item.event is not None), key=_delivery_time)
            for delivery in valid:
                await self._deliver(delivery, stream)
            for delivery in decoded:
                if delivery.event is None:
                    await self._deliver(delivery, stream)

    async def _deliver(self, delivery: Delivery, stream: JetStreamContext) -> None:
        message, event = delivery.message, delivery.event
        carrier = {name.lower(): value for name, value in (message.headers or {}).items()}
        context = propagate.extract(carrier)
        token = request_id.set(carrier.get("x-request-id"))
        try:
            with self.tracer.start_as_current_span(
                f"process {SUBJECT}", context=context, kind=trace.SpanKind.CONSUMER
            ):
                if event is None:
                    await self._dead_letter(stream, message, "schema_invalid")
                    return
                try:
                    await self.store.apply(event)
                except (SQLAlchemyError, OSError, TimeoutError, ValueError) as exc:
                    delivery_count = message.metadata.num_delivered
                    log.warning(
                        "Could not apply review on delivery %s (%s)",
                        delivery_count,
                        type(exc).__name__,
                    )
                    if delivery_count >= MAX_DELIVERIES:
                        await self._dead_letter(stream, message, "retries_exhausted")
                    else:
                        await message.nak(delay=RETRIES[delivery_count - 1])
                    return
                await message.ack()
        finally:
            request_id.reset(token)

    @staticmethod
    async def _dead_letter(stream: JetStreamContext, message: Msg, reason: str) -> None:
        sequence = message.metadata.sequence.stream
        headers = {
            "Nats-Msg-Id": f"{DURABLE}:{sequence}",
            "X-Original-Subject": SUBJECT,
            "X-Dlq-Reason": reason,
        }
        propagate.inject(headers)
        # Acknowledge the original only after the dead-letter stream accepts a copy.
        while True:
            try:
                await message.in_progress()
                await stream.publish(DLQ_SUBJECT, message.data, headers=headers)
                break
            except (NatsError, OSError, TimeoutError) as exc:
                log.warning(
                    "DLQ publish deferred at stream sequence %s (%s)", sequence, type(exc).__name__
                )
                await asyncio.sleep(1)
        log.error("Review event sent to DLQ at stream sequence %s (%s)", sequence, reason)
        await message.term()


def _delivery_time(delivery: Delivery) -> datetime:
    assert delivery.event is not None
    return delivery.event.answered_at
