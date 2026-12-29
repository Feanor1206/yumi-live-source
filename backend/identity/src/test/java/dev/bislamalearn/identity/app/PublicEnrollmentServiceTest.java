package dev.bislamalearn.identity.app;

import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.IdentityCommands.Register;
import dev.bislamalearn.identity.domain.IdentityProblem;
import dev.bislamalearn.identity.domain.Passwords;
import dev.bislamalearn.identity.infra.Accounts;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import java.time.Clock;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicEnrollmentServiceTest {
    @Test void cannotPreemptOwnerOrMutateEmailAccount() {
        var accounts=mock(Accounts.class);
        var passwords=mock(Passwords.class);
        var service=new IdentityService(accounts,null,passwords,null,null,
                mock(PlatformTransactionManager.class),Clock.systemUTC(),
                new IdentitySettings("issuer","aud",900,30,null,true,"","","",10));
        var alias=new Register("learner_test@learners.yumi.invalid","test-password-long","Test","en","UTC");
        var real=new Register("valid@example.com","test-password-long","Test","en","UTC");
        when(accounts.count()).thenReturn(0L);
        assertEquals(403,assertThrows(IdentityProblem.class,()->service.registerPublic(alias,null)).status());
        assertEquals(403,assertThrows(IdentityProblem.class,()->service.registerPublic(real,null)).status());
        assertEquals(422,assertThrows(IdentityProblem.class,()->service.register(alias,null)).status());
        verify(accounts).count();
        verifyNoMoreInteractions(accounts);
        verifyNoInteractions(passwords);
    }
}
