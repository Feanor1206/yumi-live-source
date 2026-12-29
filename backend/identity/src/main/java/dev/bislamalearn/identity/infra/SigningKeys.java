package dev.bislamalearn.identity.infra;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.KeyUse;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import dev.bislamalearn.identity.config.IdentitySettings;
import dev.bislamalearn.identity.domain.TokenSecrets;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.spec.PKCS8EncodedKeySpec;
import java.text.ParseException;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;

@Component
@DependsOnDatabaseInitialization
public class SigningKeys {
    private static final String PEM_BEGIN = "-----BEGIN PRIVATE KEY-----";
    private static final String PEM_END = "-----END PRIVATE KEY-----";

    private final IdentitySettings settings;
    private final String kid;
    private final RSASSASigner signer;
    private final JWKSet publicKeys;
    private final String jwksJson;

    SigningKeys(IdentitySettings settings, JdbcTemplate jdbc, PlatformTransactionManager transactions) {
        this.settings = settings;
        TokenSecrets secrets = new TokenSecrets(settings.keyEncryptionSecret());
        KeyMaterial material = new TransactionTemplate(transactions).execute(status -> load(jdbc, secrets));
        if (material == null) {
            throw new IllegalStateException("Signing keys are unavailable");
        }
        try {
            this.kid = material.active().getKeyID();
            this.signer = new RSASSASigner(material.active());
        } catch (JOSEException error) {
            throw new IllegalStateException("Could not initialize the signing key", error);
        }
        this.publicKeys = material.publicKeys();
        this.jwksJson = publicKeys.toString();
    }

    public JWKSet publicKeys() {
        return publicKeys;
    }

    public String jwksJson() {
        return jwksJson;
    }

    public String issue(Account.View account, Instant now) {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(account.id().toString())
                .issuer(settings.issuer())
                .audience(settings.audience())
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(settings.accessTtlSeconds())))
                .claim("roles", account.roles())
                .claim("ui_lang", account.uiLang())
                .claim("tz", account.timezone())
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256)
                .type(JOSEObjectType.JWT).keyID(kid).build(), claims);
        try {
            jwt.sign(signer);
            return jwt.serialize();
        } catch (JOSEException error) {
            throw new IllegalStateException("Could not sign the access token", error);
        }
    }

    private static KeyMaterial load(JdbcTemplate jdbc, TokenSecrets secrets) {
        jdbc.queryForList("select pg_advisory_xact_lock(391758991)");
        List<RSAKey> active = jdbc.query("""
                select kid, private_pem, public_jwk from signing_keys where retired_at is null
                """, (row, index) -> restore(secrets, row.getString("kid"), row.getString("private_pem"),
                row.getString("public_jwk")));
        RSAKey current = active.isEmpty() ? create(jdbc, secrets) : active.getFirst();
        List<com.nimbusds.jose.jwk.JWK> keys = jdbc.query("""
                select public_jwk from signing_keys
                where retired_at is null or retired_at > now() - interval '24 hours'
                order by created_at desc
                """, (row, index) -> readPublicKey(row.getString("public_jwk")));
        return new KeyMaterial(current, new JWKSet(keys));
    }

    private static RSAKey create(JdbcTemplate jdbc, TokenSecrets secrets) {
        try {
            RSAKey key = new RSAKeyGenerator(2048)
                    .keyID(TokenSecrets.id().toString()).keyUse(KeyUse.SIGNATURE).algorithm(JWSAlgorithm.RS256)
                    .generate();
            String pem = PEM_BEGIN + "\n" + Base64.getEncoder().encodeToString(key.toPrivateKey().getEncoded())
                    + "\n" + PEM_END;
            jdbc.update("insert into signing_keys(kid, private_pem, public_jwk) values (?, ?, ?::jsonb)",
                    key.getKeyID(), secrets.encrypt(key.getKeyID(), pem), key.toPublicJWK().toJSONString());
            return key;
        } catch (JOSEException error) {
            throw new IllegalStateException("Could not create the signing key", error);
        }
    }

    private static RSAKey restore(TokenSecrets secrets, String kid, String ciphertext, String publicJson) {
        try {
            String pem = secrets.decrypt(kid, ciphertext).replace(PEM_BEGIN, "").replace(PEM_END, "").strip();
            byte[] encoded = Base64.getMimeDecoder().decode(pem);
            var key = KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(encoded));
            return new RSAKey.Builder(readPublicKey(publicJson)).privateKey(key).build();
        } catch (GeneralSecurityException | IllegalArgumentException error) {
            throw new IllegalStateException("Could not read the saved signing key", error);
        }
    }

    private static RSAKey readPublicKey(String value) {
        try {
            return RSAKey.parse(value);
        } catch (ParseException error) {
            throw new IllegalStateException("Could not read the saved public signing key", error);
        }
    }

    private record KeyMaterial(RSAKey active, JWKSet publicKeys) {}
}
