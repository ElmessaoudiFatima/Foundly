package com.backend.dto.request;

import jakarta.validation.constraints.NotBlank;

/**
 * Corps de la requête POST /auth/google.
 * idToken : jeton ID Google (JWT signé par Google) renvoyé par le SDK GSI côté client.
 */
public record GoogleAuthRequest(@NotBlank String idToken) {}
