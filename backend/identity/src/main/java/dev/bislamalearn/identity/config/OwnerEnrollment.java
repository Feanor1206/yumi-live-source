package dev.bislamalearn.identity.config;

import dev.bislamalearn.identity.domain.Passwords;
import dev.bislamalearn.identity.infra.Account;
import dev.bislamalearn.identity.infra.Accounts;
import dev.bislamalearn.identity.infra.IdentityOutbox;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.time.Clock;
import java.time.ZoneId;
import java.util.Locale;

import static dev.bislamalearn.identity.config.InvitePolicy.require;

/** Issue one learner invitation from the local command line. */
@Component
class OwnerEnrollment implements ApplicationRunner {
    private final InvitePolicy gate;
    private final Accounts accounts;
    private final IdentityOutbox events;
    private final Passwords passwords;
    private final Validator validator;
    private final ObjectMapper json;
    private final Clock clock;
    private final JdbcTemplate jdbc;

    OwnerEnrollment(InvitePolicy gate, Accounts accounts, IdentityOutbox events, Passwords passwords,
                    Validator validator, ObjectMapper json, Clock clock, JdbcTemplate jdbc) {
        this.gate = gate;
        this.accounts = accounts;
        this.events = events;
        this.passwords = passwords;
        this.validator = validator;
        this.json = json;
        this.clock = clock;
        this.jdbc = jdbc;
    }

    private record Mail(@NotBlank @Email @Size(max = 254) String value) {}
    static record LearnerInput(String email, String displayName, String uiLang, String timezone, String password) {
        @Override public String toString() { return "LearnerInput[redacted]"; }
    }
    static LearnerInput validate(JsonNode data, Validator validator) {
        require(data != null && data.isObject() && data.size() == 5);
        String mail = text(data, "email", 1, 254).strip().toLowerCase(Locale.ROOT);
        require(validator.validate(new Mail(mail)).isEmpty());
        String name = text(data, "display_name", 1, 60).strip();
        require(!name.isBlank());
        String lang = text(data, "ui_lang", 2, 2);
        require("vi".equals(lang) || "en".equals(lang));
        String zone = text(data, "timezone", 2, 64);
        require(ZoneId.getAvailableZoneIds().contains(zone));
        String password = text(data, "password", 20, 128);
        require(!password.isBlank() && password.equals(password.strip()));
        return new LearnerInput(mail, name, lang, zone, password);
    }
    private static String text(JsonNode data, String field, int min, int max) {
        JsonNode value = data.get(field);
        require(value != null && value.isString());
        String s = value.asString();
        int n = s.codePointCount(0, s.length());
        require(n >= min && n <= max && s.codePoints().noneMatch(Character::isISOControl));
        return s;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!gate.active()) return;
        require(InvitePolicy.DB.equals(jdbc.queryForObject("select current_database()", String.class)));
        require(InvitePolicy.ROLE.equals(jdbc.queryForObject("select current_user", String.class)));
        require(InvitePolicy.DB_MARK.equals(jdbc.queryForObject("""
            select pg_catalog.shobj_description(oid,'pg_database') from pg_database where datname=current_database()
            """, String.class)));
        require(Boolean.TRUE.equals(jdbc.queryForObject("""
            select current_setting('server_version_num')::int / 10000 = 18
               and host(inet_server_addr()) = '127.0.0.1' and inet_server_port()=15433
               and not (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls)
            from pg_roles where rolname=current_user
            """, Boolean.class)));
        if (gate.invite().isEmpty()) return;
        require(Boolean.TRUE.equals(jdbc.queryForObject("""
            select pg_try_advisory_xact_lock(hashtext('yumi-first-learner-owner-enrollment')::bigint)
            """, Boolean.class)));
        require(accounts.count() == 0);

        LearnerInput command;
        try {
            Path p = Path.of(gate.invite());
            Path parent = p.getParent();
            require(p.isAbsolute() && p.equals(p.toRealPath()) && p.getFileName().toString().equals("owner-invite.json")
                    && parent.getFileName().toString().equals("identity-enrollment")
                    && Files.isDirectory(parent, LinkOption.NOFOLLOW_LINKS)
                    && Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS) && Files.size(p) <= 4096
                    && Files.getOwner(p).equals(Files.getOwner(parent))
                    && Files.getPosixFilePermissions(parent).equals(PosixFilePermissions.fromString("rwx------"))
                    && Files.getPosixFilePermissions(p).equals(PosixFilePermissions.fromString("rw-------"))
                    && Integer.valueOf(1).equals(Files.getAttribute(p, "unix:nlink", LinkOption.NOFOLLOW_LINKS)));
            command = validate(json.readTree(Files.readAllBytes(p)), validator);
        } catch (Exception error) {
            // Parser errors can contain credentials. Keep them out of the exception chain.
            throw InvitePolicy.bad();
        }
        String hash;
        try { hash = passwords.encodeNew(command.password(), "password"); }
        catch (RuntimeException error) { throw InvitePolicy.bad(); }
        var now = clock.instant();
        Account learner = new Account(command.email(), hash, command.displayName(), command.uiLang(),
                command.timezone(), Account.LEARNER_ROLES, now);
        accounts.saveAndFlush(learner);
        events.registered(learner.view(), now);
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                new org.springframework.transaction.support.TransactionSynchronization() {
                    @Override public void afterCommit() {
                        LoggerFactory.getLogger(OwnerEnrollment.class).info("OWNER_ENROLLMENT_COMMITTED learner=1");
                    }
                });
    }
}
