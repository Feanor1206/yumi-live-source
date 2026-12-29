# Running the backend locally

Use a development machine with its own database and message broker. Keep the production ports, credentials and data separate.

## Learner

Install Python 3.12 and uv. From the repository root, run

```sh
cd backend/learner
uv sync --frozen
```

Set these environment variables before you start the service.

| Variable | Local value |
| --- | --- |
| `DATABASE_URL` | An empty PostgreSQL database with a dedicated test role |
| `NATS_URL` | Your test NATS server with JetStream enabled |
| `JWKS_URL` | The public key endpoint for your test identity service |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Values that match the tokens issued by that service |
| `INTERNAL_API_TOKEN` | A new secret used only for local testing |
| `DEFAULT_TIMEZONE` | An IANA time zone |
| `PORT` | `18091` |

Set up the NATS streams and identity service separately. Check that `DATABASE_URL` points to the empty test database before applying migrations.

```sh
uv run alembic upgrade head
uv run uvicorn app.main:create_app --factory --host 127.0.0.1 --port 18091 --workers 1
```

## Origin adapter

The Mac deployment used Node.js 24.24.0 on Apple silicon. The adapter uses built-in modules, including `node:sqlite`. To check the syntax without starting any services, run these commands from the repository root.

```sh
cd backend/edge-adapter
node --check adapter-loopback.mjs
node --check contract.mjs
node --check session-start-gate.mjs
node --check session-ledger.mjs
```

To run the adapter, configure all five upstream services on loopback and match the browser origin settings in `contract.mjs`. Generate a fresh 64-character hexadecimal guard and initialize an empty session ledger. Pass their absolute paths as `--guard-file` and `--session-ledger`. Keep the macOS platform and ownership checks in place.

The original handoff verified all 24 files by hash and checked Python, JSON, TOML and Node syntax. It didn’t exercise a request across the services. See [the Mac inventory](mac-live-source-provenance.md) for details.
