package dev.bislamalearn.identity.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.web.util.matcher.RequestMatcher;

import java.net.URI;
import java.util.Locale;

/** Use deployment settings to decide which hosts to reject. Clients can supply forwarded headers. */
final class IdentityBoundary implements RequestMatcher {
    private final String origin;

    IdentityBoundary(String configured) {
        origin = configured == null ? "" : configured;
        if (!origin.isEmpty()) {
            URI parsed;
            try {
                parsed = URI.create(origin);
            } catch (IllegalArgumentException invalid) {
                throw invalidOrigin();
            }
            String host = parsed.getHost();
            int port = parsed.getPort();
            if (host == null || port == 0 || port == 443 || port > 65535
                    || !origin.equals("https://" + host.toLowerCase(Locale.ROOT) + (port < 0 ? "" : ":" + port))) {
                throw invalidOrigin();
            }
        }
    }

    private static IllegalArgumentException invalidOrigin() {
        return new IllegalArgumentException("PUBLIC_ORIGIN must be a single canonical HTTPS origin");
    }

    @Override
    public boolean matches(HttpServletRequest request) {
        // In the local lab, only the GET routes listed above are public.
        if (origin.isEmpty()) {
            return true;
        }
        if ("GET".equals(request.getMethod()) || "HEAD".equals(request.getMethod())) {
            return false;
        }
        return !single(request, "Origin", origin, false)
                || !single(request, "Sec-Fetch-Site", "same-origin", true);
    }

    private static boolean single(HttpServletRequest request, String name, String expected, boolean optional) {
        var values = request.getHeaders(name);
        if (values == null || !values.hasMoreElements()) {
            return optional;
        }
        return expected.equals(values.nextElement()) && !values.hasMoreElements();
    }
}
