package dev.bislamalearn.content;

import io.micrometer.tracing.Tracer;
import io.micrometer.tracing.propagation.Propagator;
import org.slf4j.MDC;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

@Component
class ContentTrace {
    private final ObjectProvider<Tracer> tracer;
    private final ObjectProvider<Propagator> propagation;

    ContentTrace(ObjectProvider<Tracer> tracer, ObjectProvider<Propagator> propagation) {
        this.tracer = tracer;
        this.propagation = propagation;
    }

    ObjectNode headers() {
        var headers = ContentJson.object();
        var active = tracer.getIfAvailable();
        var propagator = propagation.getIfAvailable();
        if (active != null && active.currentSpan() != null && propagator != null) {
            propagator.inject(active.currentSpan().context(), headers, ObjectNode::put);
        }
        var requestId = MDC.get("request_id");
        if (requestId != null) {
            headers.put("request_id", requestId);
        }
        return headers;
    }

    void withContext(String name, JsonNode headers, Runnable work) {
        var active = tracer.getIfAvailable();
        var propagator = propagation.getIfAvailable();
        String previous = MDC.get("request_id");
        String requestId = headers.path("request_id").asString(null);
        if (requestId != null) {
            MDC.put("request_id", requestId);
        }
        try {
            if (active == null || propagator == null) {
                work.run();
                return;
            }
            var span = propagator.extract(headers, (node, nameKey) -> node.path(nameKey).asString(null))
                    .name(name).start();
            try (var scope = active.withSpan(span)) {
                work.run();
            } catch (RuntimeException failure) {
                span.error(failure);
                throw failure;
            } finally {
                span.end();
            }
        } finally {
            if (previous == null) {
                MDC.remove("request_id");
            } else {
                MDC.put("request_id", previous);
            }
        }
    }
}
