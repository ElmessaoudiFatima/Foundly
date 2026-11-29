package com.backend.service;

import com.backend.dto.request.GoogleAuthRequest;
import com.backend.dto.request.LoginRequest;
import com.backend.dto.request.RefreshRequest;
import com.backend.dto.request.RegisterRequest;
import com.backend.dto.response.AuthSessionResponse;

import java.util.UUID;

/**
 * Contrat du service d'authentification.
 * Consommé uniquement par AuthController.
 */
public interface AuthService {

    AuthSessionResponse register(RegisterRequest request);

    AuthSessionResponse login(LoginRequest request);

    /**
     * Connexion ou inscription via compte Google (jeton ID vérifié côté serveur).
     */
    AuthSessionResponse authenticateWithGoogle(GoogleAuthRequest request);

    /**
     * Renouvellement de session via le refresh token opaque brut.
     */
    AuthSessionResponse refresh(String rawRefreshToken);

    /**
     * Déconnexion : révoque tous les refresh tokens actifs de l'utilisateur.
     */
    void logout(UUID userId);

    /**
     * Demande de réinitialisation : envoie un mot de passe temporaire par e-mail si le compte
     * existe et utilise une connexion par mot de passe. Réponse toujours neutre (anti-énumération).
     */
    void requestPasswordReset(String email);
}
