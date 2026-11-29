package com.backend.security;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Duration;
import java.util.Collections;
import java.util.Map;
import java.util.Optional;

import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Vérifie les jetons ID Google (OAuth 2.0 / OpenID Connect) côté serveur.
 */
@Service
public class GoogleTokenVerificationService {

    private static final Logger log = LoggerFactory.getLogger(GoogleTokenVerificationService.class);
    private static final String TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";

    private final GoogleIdTokenVerifier verifier;
    private final String configuredClientId;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public GoogleTokenVerificationService(@Value("${foundly.google.client-id:}") String clientId) {
        String trimmed = clientId != null ? clientId.trim() : "";
        this.configuredClientId = trimmed;
        if (trimmed.isBlank()) {
            this.verifier = null;
            log.warn("foundly.google.client-id est vide : la connexion Google est désactivée.");
        } else {
            this.verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                    .setAudience(Collections.singletonList(trimmed))
                    .setAcceptableTimeSkewSeconds(300)
                    .build();
            log.info("Google Sign-In activé (client OAuth) : {}…", trimmed.substring(0, Math.min(20, trimmed.length())));
        }
    }

    public record GoogleProfile(String googleId, String email, String givenName, String familyName, boolean emailVerified) {}

    public Optional<GoogleProfile> verify(String idToken) {
        if (verifier == null) {
            throw new IllegalStateException("Connexion Google non configurée : définissez foundly.google.client-id.");
        }
        if (idToken == null || idToken.isBlank()) {
            return Optional.empty();
        }
        String trimmedToken = idToken.trim();

        Optional<GoogleProfile> fromLibrary = verifyWithLibrary(trimmedToken);
        if (fromLibrary.isPresent()) {
            return fromLibrary;
        }

        log.info("Vérification locale Google échouée, tentative via tokeninfo…");
        return verifyViaTokenInfo(trimmedToken);
    }

    private Optional<GoogleProfile> verifyWithLibrary(String idToken) {
        try {
            GoogleIdToken token = verifier.verify(idToken);
            if (token == null) {
                return Optional.empty();
            }
            return profileFromPayload(token.getPayload());
        } catch (GeneralSecurityException | IOException e) {
            log.warn("Bibliothèque Google ID token : {}", e.getMessage());
            return Optional.empty();
        }
    }

  @SuppressWarnings("unchecked")
  private Optional<GoogleProfile> verifyViaTokenInfo(String idToken) {
        try {
            String url = TOKENINFO_URL + "?id_token=" + URLEncoder.encode(idToken, StandardCharsets.UTF_8);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("tokeninfo HTTP {} : {}", response.statusCode(), response.body());
                return Optional.empty();
            }
            Map<String, Object> body = objectMapper.readValue(response.body(), Map.class);
            if (body.containsKey("error")) {
                log.warn("tokeninfo erreur : {}", body.get("error"));
                return Optional.empty();
            }
            String aud = stringVal(body.get("aud"));
            String azp = stringVal(body.get("azp"));
            if (!configuredClientId.equals(aud) && !configuredClientId.equals(azp)) {
                log.warn("tokeninfo audience incorrecte : aud={}, azp={}, attendu={}", aud, azp, configuredClientId);
                return Optional.empty();
            }
            String email = stringVal(body.get("email"));
            if (email == null || email.isBlank()) {
                return Optional.empty();
            }
            String sub = stringVal(body.get("sub"));
            if (sub == null || sub.isBlank()) {
                return Optional.empty();
            }
            String given = stringVal(body.get("given_name"));
            String family = stringVal(body.get("family_name"));
            if (given == null || given.isBlank()) {
                String full = stringVal(body.get("name"));
                if (full != null && !full.isBlank()) {
                    String[] parts = full.trim().split("\\s+", 2);
                    given = parts[0];
                    family = parts.length > 1 ? parts[1] : "Google";
                } else {
                    given = "Utilisateur";
                    family = "Google";
                }
            }
            if (family == null || family.isBlank()) {
                family = given;
            }
            boolean emailVerified = parseBool(body.get("email_verified"));
            return Optional.of(new GoogleProfile(sub, email.toLowerCase(), given, family, emailVerified));
        } catch (Exception e) {
            log.warn("tokeninfo indisponible : {}", e.getMessage());
            return Optional.empty();
        }
    }

    private Optional<GoogleProfile> profileFromPayload(GoogleIdToken.Payload payload) {
        String email = payload.getEmail();
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        String given = payload.get("given_name") != null ? payload.get("given_name").toString() : "";
        String family = payload.get("family_name") != null ? payload.get("family_name").toString() : "";
        if (given.isBlank() && family.isBlank()) {
            String full = payload.get("name") != null ? payload.get("name").toString() : "Utilisateur";
            String[] parts = full.trim().split("\\s+", 2);
            given = parts[0];
            family = parts.length > 1 ? parts[1] : "Google";
        }
        Boolean verified = payload.getEmailVerified();
        return Optional.of(new GoogleProfile(
                payload.getSubject(),
                email.toLowerCase(),
                given,
                family.isBlank() ? given : family,
                Boolean.TRUE.equals(verified)
        ));
    }

    private static String stringVal(Object o) {
        return o == null ? null : o.toString();
    }

    private static boolean parseBool(Object o) {
        if (o == null) return false;
        if (o instanceof Boolean b) return b;
        return "true".equalsIgnoreCase(o.toString());
    }
}