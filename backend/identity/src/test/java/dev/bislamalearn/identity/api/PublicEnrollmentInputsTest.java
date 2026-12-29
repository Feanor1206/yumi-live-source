package dev.bislamalearn.identity.api;

import dev.bislamalearn.identity.domain.IdentityProblem;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class PublicEnrollmentInputsTest {
    private final IdentityInputs inputs = new IdentityInputs(Validation.buildDefaultValidatorFactory().getValidator());
    private final JsonMapper json = JsonMapper.builder().build();
    private JsonNode reg(String username) {
        var o=json.createObjectNode();
        o.put("username", username); o.put("display_name","Learner"); o.put("password","test-password-long"); o.put("ui_lang","vi"); o.put("timezone","Asia/Ho_Chi_Minh"); return o;
    }
    @Test void usernameCanonicalAndExistingEmailLoginUnchanged() {
        assertEquals("learner_123@learners.yumi.invalid", inputs.registerPublic(reg("Learner_123")).email());
        var login=json.createObjectNode(); login.put("email","Learner_123");login.put("password","test-password-long");
        assertEquals("learner_123@learners.yumi.invalid",inputs.login(login).email());
        login.put("email","Existing@Example.com"); assertEquals("existing@example.com",inputs.login(login).email());
        login.put("email","learner_123@learners.yumi.invalid"); assertEquals(422,assertThrows(IdentityProblem.class,()->inputs.login(login)).status());
    }
    @Test void rejectInvalidReservedAndUnexpectedPrivilegeInputs() {
        for(String bad:new String[]{"ab","x".repeat(25),"a-b","名字","a@b.com","___","_abc"," admin","abc ","admin","support_agent","root","YUMI_staff"})
            assertEquals(422,assertThrows(IdentityProblem.class,()->inputs.registerPublic(reg(bad))).status(),bad);
        var shortPassword=(tools.jackson.databind.node.ObjectNode)reg("learner_1");shortPassword.put("password","too-short");
        assertEquals(422,assertThrows(IdentityProblem.class,()->inputs.registerPublic(shortPassword)).status());
        for(String field:new String[]{"email","invite_code","roles","admin","id","email_verified"}) {
            var bad=(tools.jackson.databind.node.ObjectNode)reg("learner_1");bad.put(field,"not-allowed");
            assertEquals(422,assertThrows(IdentityProblem.class,()->inputs.registerPublic(bad)).status(),field);
        }
    }
    @Test void inviteCannotClaimReservedNamespace() {
        var invite=json.createObjectNode();invite.put("email","learner_1@LEARNERS.YUMI.INVALID");invite.put("password","test-password-long");invite.put("display_name","Learner");invite.put("ui_lang","vi");invite.put("timezone","Asia/Ho_Chi_Minh");invite.put("invite_code","fixture");
        assertEquals(422,assertThrows(IdentityProblem.class,()->inputs.register(invite)).status());
        invite.put("email","learner_1@learners.yumi.invalid.");assertEquals(422,assertThrows(IdentityProblem.class,()->inputs.register(invite)).status());
        invite.put("email","real@example.com");assertEquals("real@example.com",inputs.register(invite).email());
    }
}
