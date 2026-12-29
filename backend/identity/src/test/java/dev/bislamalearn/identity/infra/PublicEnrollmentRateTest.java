package dev.bislamalearn.identity.infra;

import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.IdentityProblem;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class PublicEnrollmentRateTest {
    static class Counts extends StringRedisTemplate {
        Long next; boolean unavailable; int calls; String lastIpKey;
        @Override public <T> T execute(RedisScript<T> script,List<String> keys,Object... args) {
            calls++; lastIpKey=keys.getFirst(); if(unavailable)throw new DataAccessResourceFailureException("test fixture");
            assertEquals(3,keys.size());assertTrue(keys.getFirst().matches("idn:auth:public-signup:ip:[0-9a-f]{64}"));
            assertEquals("idn:auth:public-signup:global",keys.get(1)); assertEquals("idn:auth:public-signup:daily",keys.getLast());
            String code=script.getScriptAsString();assertTrue(code.contains("3600"));assertTrue(code.contains("600"));
            assertTrue(code.contains("5"));assertTrue(code.contains("30"));assertTrue(code.contains("200"));assertTrue(code.contains("86400"));
            return script.getResultType().cast(next);
        }
    }
    @Test void separateAtomicQuotasAndFailClosed() {
        var c=new Counts();var limiter=new AuthRateLimiter(c,new IdentitySettings("issuer","aud",900,30,null,true,"","","",10));
        c.next=1L; assertDoesNotThrow(()->limiter.checkPublicRegistration("192.0.2.1"));
        assertDoesNotThrow(()->limiter.checkPublicRegistration("2001:db8::1")); String ipv6=c.lastIpKey;
        assertDoesNotThrow(()->limiter.checkPublicRegistration("2001:db8::2"));assertEquals(ipv6,c.lastIpKey);
        c.next=0L; assertEquals(429,assertThrows(IdentityProblem.class,()->limiter.checkPublicRegistration("192.0.2.1")).status());
        c.next=null; assertEquals(503,assertThrows(IdentityProblem.class,()->limiter.checkPublicRegistration("192.0.2.1")).status());
        c.next=2L; assertEquals(503,assertThrows(IdentityProblem.class,()->limiter.checkPublicRegistration("192.0.2.1")).status());
        c.unavailable=true; assertEquals(503,assertThrows(IdentityProblem.class,()->limiter.checkPublicRegistration("192.0.2.1")).status());
        int before=c.calls;for(String ip:new String[]{"127.0.0.1","::1","0.0.0.0","localhost","","example.com","192.0.2.1, 127.0.0.1"})
            assertEquals(403,assertThrows(IdentityProblem.class,()->limiter.checkPublicRegistration(ip)).status());
        assertEquals(before,c.calls);
    }
}
