package dev.bislamalearn.identity.api;

import dev.bislamalearn.identity.app.IdentityService;
import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.config.SelfEnrollmentPolicy;
import dev.bislamalearn.identity.domain.IdentityCommands.Register;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.infra.Account;
import dev.bislamalearn.identity.infra.AuthRateLimiter;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import tools.jackson.databind.node.ObjectNode;
import tools.jackson.databind.json.JsonMapper;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class PublicEnrollmentControllerTest {
    private final IdentityService service=mock(IdentityService.class);
    private final AuthRateLimiter limiter=mock(AuthRateLimiter.class);
    private final SelfEnrollmentPolicy policy=mock(SelfEnrollmentPolicy.class);
    private final IdentityController controller=new IdentityController(
            new IdentityInputs(Validation.buildDefaultValidatorFactory().getValidator()),service,
            new IdentitySettings("issuer","aud",900,30,null,true,"","","",10),
            null,limiter,null,policy);
    private final MockHttpServletRequest request=new MockHttpServletRequest();
    private ObjectNode input() {
        request.setRemoteAddr("203.0.113.4");
        var json=JsonMapper.builder().build().createObjectNode();
        json.put("username","Learner_Test"); json.put("display_name","Learner");
        json.put("password","test-password-long"); json.put("ui_lang","en"); json.put("timezone","UTC");
        return json;
    }
    @Test void disabledDoesNotConsumeQuotaOrCreateAccounts() {
        assertEquals(403,assertThrows(IdentityProblem.class,()->controller.registerPublic(input(),request)).status());
        verifyNoInteractions(service,limiter);
    }
    @Test void successMapsUsernameAndRetainsPrivateSessionCookie() {
        when(policy.enabled()).thenReturn(true);
        var account=new Account.View(UUID.randomUUID(),"learner_test@learners.yumi.invalid","Learner",List.of("learner"),"en","UTC",0,null,Instant.EPOCH);
        when(service.registerPublic(any(),any())).thenReturn(new IdentityService.SessionTokens(
                new IdentityService.AuthTokens("synthetic-access","Bearer",900,account),"synthetic-refresh"));
        var response=controller.registerPublic(input(),request);
        assertEquals(201,response.getStatusCode().value());
        assertEquals("no-store",response.getHeaders().getCacheControl());
        assertEquals(List.of("learner"),response.getBody().user().roles());
        assertEquals("learner_test", response.getBody().user().email());
        assertEquals("learner_test", IdentityController.publicView(account).email());
        var real=new Account.View(account.id(),"real@example.com",account.displayName(),account.roles(),account.uiLang(),account.timezone(),account.dailyGoalXp(),account.activeCourseId(),account.createdAt());
        assertSame(real, IdentityController.publicView(real));
        String cookie=response.getHeaders().getFirst("Set-Cookie");
        assertTrue(cookie.contains("HttpOnly")); assertTrue(cookie.contains("Secure")); assertTrue(cookie.contains("SameSite=Strict"));
        assertFalse(cookie.contains("Domain="));
        verify(limiter).checkPublicRegistration("203.0.113.4");
        verify(service).registerPublic(eq(new Register("learner_test@learners.yumi.invalid","test-password-long","Learner","en","UTC")),any());
        verifyNoMoreInteractions(service);
    }
    @Test void duplicateAndQuotaFailureDoNotFallThrough() {
        when(policy.enabled()).thenReturn(true);
        when(service.registerPublic(any(),any())).thenThrow(new IdentityProblem(409,"EMAIL_TAKEN","fixture"));
        var error=assertThrows(IdentityProblem.class,()->controller.registerPublic(input(),request));
        assertEquals(409,error.status()); assertEquals("USERNAME_TAKEN",error.code());
        reset(service);
        doThrow(new IdentityProblem(429,"RATE_LIMITED","fixture")).when(limiter).checkPublicRegistration(anyString());
        assertEquals(429,assertThrows(IdentityProblem.class,()->controller.registerPublic(input(),request)).status());
        verifyNoInteractions(service);
    }
}
