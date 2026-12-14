package com.backend.config;

import com.backend.entity.Associe;
import com.backend.entity.AuditEvent;
import com.backend.entity.DocumentEntity;
import com.backend.entity.Dossier;
import com.backend.entity.EtapeWorkflow;
import com.backend.entity.Gerant;
import com.backend.entity.NotificationEntity;
import com.backend.entity.Paiement;
import com.backend.entity.SuiviEtape;
import com.backend.entity.Utilisateur;
import com.backend.entity.WorkflowVersion;
import com.backend.enums.ActorType;
import com.backend.enums.AuditEventAction;
import com.backend.enums.DossierStatus;
import com.backend.enums.DocumentReviewStatus;
import com.backend.enums.DocumentSource;
import com.backend.enums.LegalFormCode;
import com.backend.enums.ModeNominationGerant;
import com.backend.enums.NotificationChannel;
import com.backend.enums.NotificationType;
import com.backend.enums.PaymentStatus;
import com.backend.enums.RoleUtilisateur;
import com.backend.enums.StepStatus;
import com.backend.enums.WorkflowStatus;
import com.backend.repository.AssocieRepository;
import com.backend.repository.AuditEventRepository;
import com.backend.repository.DocumentRepository;
import com.backend.repository.DossierRepository;
import com.backend.repository.EtapeWorkflowRepository;
import com.backend.repository.GerantRepository;
import com.backend.repository.NotificationRepository;
import com.backend.repository.PaiementRepository;
import com.backend.repository.SuiviEtapeRepository;
import com.backend.repository.UtilisateurRepository;
import com.backend.repository.WorkflowVersionRepository;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * Jeu de données de présentation DEMO : dossiers remplis, files agent, KPIs admin,
 * paiements, notifications, associés/gérants, versions de workflow.
 */
@Component
@Order(2)
public class DemoScenarioSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoScenarioSeeder.class);

    @Value("${foundly.upload.dir:./uploads}")
    private String uploadBaseDir;

    private final UtilisateurRepository utilisateurRepository;
    private final DossierRepository dossierRepository;
    private final SuiviEtapeRepository suiviEtapeRepository;
    private final DocumentRepository documentRepository;
    private final AuditEventRepository auditEventRepository;
    private final PaiementRepository paiementRepository;
    private final NotificationRepository notificationRepository;
    private final AssocieRepository associeRepository;
    private final GerantRepository gerantRepository;
    private final WorkflowVersionRepository workflowVersionRepository;
    private final EtapeWorkflowRepository etapeWorkflowRepository;
    private final PasswordEncoder passwordEncoder;

    public DemoScenarioSeeder(
            UtilisateurRepository utilisateurRepository,
            DossierRepository dossierRepository,
            SuiviEtapeRepository suiviEtapeRepository,
            DocumentRepository documentRepository,
            AuditEventRepository auditEventRepository,
            PaiementRepository paiementRepository,
            NotificationRepository notificationRepository,
            AssocieRepository associeRepository,
            GerantRepository gerantRepository,
            WorkflowVersionRepository workflowVersionRepository,
            EtapeWorkflowRepository etapeWorkflowRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.utilisateurRepository = utilisateurRepository;
        this.dossierRepository = dossierRepository;
        this.suiviEtapeRepository = suiviEtapeRepository;
        this.documentRepository = documentRepository;
        this.auditEventRepository = auditEventRepository;
        this.paiementRepository = paiementRepository;
        this.notificationRepository = notificationRepository;
        this.associeRepository = associeRepository;
        this.gerantRepository = gerantRepository;
        this.workflowVersionRepository = workflowVersionRepository;
        this.etapeWorkflowRepository = etapeWorkflowRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        log.info("=== Foundly DemoScenarioSeeder: debut ===");

        Utilisateur aya = requireUser("aya.mansouri@gmail.com");
        Utilisateur salma = requireUser("salma.idrissi@gmail.com");
        Utilisateur youssef = requireUser("youssef.amrani@gmail.com");
        Utilisateur imane = requireUser("imane.dennis@gmail.com");
        Utilisateur omar = requireUser("omar.alaoui@gmail.com");
        Utilisateur mehdi = requireUser("mehdi.tazi@gmail.com");
        Utilisateur kenza = requireUser("kenza.bennani@gmail.com");
        Utilisateur hajar = seedEntrepreneur("Hajar", "Chraibi", "hajar.chraibi@gmail.com", "H778899", "0688112233");
        Utilisateur anas = seedEntrepreneur("Anas", "Benjelloun", "anas.benjelloun@gmail.com", "A334455", "0677001122");
        Utilisateur nadia = seedEntrepreneur("Nadia", "Senhaji", "nadia.senhaji@gmail.com", "NS112233", "0655443322");

        seedDossierIfMissing("FND-2026-01001", "Atelier Nour", LegalFormCode.AUTO_ENTREPRENEUR,
                DossierStatus.BROUILLON, "Casablanca-Settat", BigDecimal.ZERO, aya, 1, null,
                "Création de contenu photo et formation artisanale.", "12 Rue Allal Ben Abdellah, Casablanca");
        seedDossierIfMissing("FND-2026-01002", "Olive Tech", LegalFormCode.SARL,
                DossierStatus.A_CORRIGER, "Rabat-Sale-Kenitra", new BigDecimal("120000"), aya, 9,
                "Le justificatif de siège (contrat de bail) est illisible et incomplet page 2.",
                "Éditeur de logiciels de traçabilité oléicole.", "8 Avenue Mohamed V, Rabat");
        seedDossierIfMissing("FND-2026-01003", "Pixel Atlas", LegalFormCode.SARL_AU,
                DossierStatus.FINALISE, "Casablanca-Settat", new BigDecimal("80000"), aya, 42, null,
                "Studio de design digital et identité de marque.", "45 Boulevard Zerktouni, Casablanca");

        seedDossierIfMissing("FND-2026-02011", "Sahara Solar", LegalFormCode.SA,
                DossierStatus.EN_COURS, "Marrakech-Safi", new BigDecimal("500000"), imane, 12, null,
                "Installation de centrales photovoltaïques.", "Lot 22 Zone industrielle Sidi Ghanem, Marrakech");
        seedDossierIfMissing("FND-2026-02012", "Atlas Freight", LegalFormCode.SARL,
                DossierStatus.EN_COURS, "Tanger-Tetouan-Al Hoceima", new BigDecimal("180000"), omar, 14, null,
                "Logistique et transport international.", "Zone franche Tanger Med");
        seedDossierIfMissing("FND-2026-02013", "Palmier Media", LegalFormCode.SARL_AU,
                DossierStatus.EN_COURS, "Fes-Meknes", new BigDecimal("60000"), salma, 18, null,
                "Agence de communication et production audiovisuelle.", "3 Rue de Fès, Meknès");
        seedDossierIfMissing("FND-2026-02014", "GreenSouk", LegalFormCode.AUTO_ENTREPRENEUR,
                DossierStatus.SOUMIS, "Casablanca-Settat", BigDecimal.ZERO, mehdi, 3, null,
                "Vente de produits bio en circuit court.", "Marché central Derb Ghallef, Casablanca");
        seedDossierIfMissing("FND-2026-02015", "Dar Lina", LegalFormCode.SARL,
                DossierStatus.SOUMIS, "Souss-Massa", new BigDecimal("90000"), kenza, 2, null,
                "Hébergement touristique et riads.", "Hay Mohammadi, Agadir");
        seedDossierIfMissing("FND-2026-02016", "Citrus Labs", LegalFormCode.SARL,
                DossierStatus.EN_COURS, "Rabat-Sale-Kenitra", new BigDecimal("110000"), hajar, 5, null,
                "Recherche agritech et analyses de sols.", "Technopark Rabat");
        seedDossierIfMissing("FND-2026-02017", "Nomad Foods", LegalFormCode.SARL,
                DossierStatus.FINALISE, "Oriental", new BigDecimal("75000"), anas, 60, null,
                "Transformation agroalimentaire.", "Zone industrielle Oujda");
        seedDossierIfMissing("FND-2026-02018", "Argania Beauty", LegalFormCode.SARL_AU,
                DossierStatus.FINALISE, "Souss-Massa", new BigDecimal("45000"), nadia, 90, null,
                "Cosmétiques à base d'argan.", "Coopérative Tiznit");
        seedDossierIfMissing("FND-2026-02019", "Maghreb Invest Holding", LegalFormCode.SA,
                DossierStatus.FINALISE, "Casablanca-Settat", new BigDecimal("1000000"), youssef, 120, null,
                "Holding d'investissement.", "Twin Center, Casablanca");
        seedDossierIfMissing("FND-2026-02020", "Essaouira Craft", LegalFormCode.AUTO_ENTREPRENEUR,
                DossierStatus.FINALISE, "Marrakech-Safi", BigDecimal.ZERO, anas, 75, null,
                "Artisanat du bois de thuya.", "Médina d'Essaouira");
        seedDossierIfMissing("FND-2026-02021", "Tetouan Soft", LegalFormCode.SARL,
                DossierStatus.EN_COURS, "Tanger-Tetouan-Al Hoceima", new BigDecimal("130000"), hajar, 7, null,
                "Édition de logiciels métier.", "Avenue Hassan II, Tétouan");

        positionDossier("FND-2026-01002", 4, DossierStatus.A_CORRIGER);
        positionDossier("FND-2026-02011", 6, DossierStatus.EN_COURS);
        positionDossier("FND-2026-02012", 7, DossierStatus.EN_COURS);
        positionDossier("FND-2026-02013", 8, DossierStatus.EN_COURS);
        positionDossier("FND-2026-02014", 1, DossierStatus.SOUMIS);
        positionDossier("FND-2026-02015", 1, DossierStatus.SOUMIS);
        positionDossier("FND-2026-02016", 4, DossierStatus.EN_COURS);
        positionDossier("FND-2026-02021", 5, DossierStatus.EN_COURS);

        enrichCompanyDossier("FND-2025-04821",
                "Studio de production audiovisuelle et post-production.",
                "17 Rue Ibnou Katir, Maarif, Casablanca",
                new BigDecimal("100"), 1000,
                List.of(new Share("El Mansouri", "Aya", "BK789456", 600, "60.00", "60000"),
                        new Share("Bennani", "Karim", "KB223344", 400, "40.00", "40000")),
                true);
        enrichCompanyDossier("FND-2026-01002",
                "Éditeur de logiciels de traçabilité oléicole.",
                "8 Avenue Mohamed V, Rabat",
                new BigDecimal("100"), 1200,
                List.of(new Share("El Mansouri", "Aya", "BK789456", 700, "58.33", "70000"),
                        new Share("Idrissi", "Salma", "AB654321", 500, "41.67", "50000")),
                true);
        enrichCompanyDossier("FND-2026-01003",
                "Studio de design digital et identité de marque.",
                "45 Boulevard Zerktouni, Casablanca",
                new BigDecimal("100"), 800,
                List.of(new Share("El Mansouri", "Aya", "BK789456", 800, "100.00", "80000")),
                true);
        enrichCompanyDossier("FND-2025-04836",
                "Maison d'hôtes et restauration gastronomique.",
                "Quartier Hassan, Rabat",
                new BigDecimal("100"), 500,
                List.of(new Share("Idrissi", "Salma", "AB654321", 500, "100.00", "50000")),
                true);
        enrichCompanyDossier("FND-2025-04812",
                "Cabinet de conseil en transformation digitale.",
                "Sidi Maarouf, Casablanca",
                new BigDecimal("100"), 1500,
                List.of(new Share("Amrani", "Youssef", "C987654", 900, "60.00", "90000"),
                        new Share("Tazi", "Mehdi", "CD112233", 600, "40.00", "60000")),
                true);
        enrichCompanyDossier("FND-2025-04850",
                "Dispositifs médicaux connectés.",
                "Tanger Tech City",
                new BigDecimal("100"), 800,
                List.of(new Share("Tazi", "Mehdi", "CD112233", 800, "100.00", "80000")),
                true);
        enrichCompanyDossier("FND-2025-04862",
                "Flotte de bus électriques interurbains.",
                "Ain Sebaa, Casablanca",
                new BigDecimal("100"), 2000,
                List.of(new Share("Bennani", "Kenza", "G445566", 1200, "60.00", "120000"),
                        new Share("Alaoui", "Omar", "F543210", 800, "40.00", "80000")),
                false);
        enrichCompanyDossier("FND-2025-04798",
                "Exploitation agricole et export d'agrumes.",
                "Route de l'Ourika, Marrakech",
                new BigDecimal("100"), 3500,
                List.of(new Share("Dennis", "Imane", "EE123456", 2000, "57.14", "200000"),
                        new Share("El Fassi", "Nadia", "NF998877", 1500, "42.86", "150000")),
                true);

        fillDocumentsAndReviews();
        fillPayments();
        fillNotifications();
        fillClaimsAndHistory();
        seedDemoWorkflowVersions();

        log.info("=== Foundly DemoScenarioSeeder: termine ({} dossiers) ===", dossierRepository.count());
    }

    private Utilisateur requireUser(String email) {
        return utilisateurRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalStateException("Utilisateur de démo manquant : " + email));
    }

    private Utilisateur seedEntrepreneur(String prenom, String nom, String email, String cin, String telephone) {
        return utilisateurRepository.findByEmail(email).orElseGet(() -> {
            Utilisateur u = new Utilisateur();
            u.setPrenom(prenom);
            u.setNom(nom);
            u.setEmail(email);
            u.setPassword(passwordEncoder.encode("Pass123456!"));
            u.setRole(RoleUtilisateur.ENTREPRENEUR);
            u.setActif(true);
            u.setCin(cin);
            u.setTelephone(telephone);
            u.setLastActivityAt(Instant.now());
            return utilisateurRepository.save(u);
        });
    }

    private void seedDossierIfMissing(
            String ref, String nom, LegalFormCode forme, DossierStatus statut, String region,
            BigDecimal capital, Utilisateur entrepreneur, int daysAgo, String motif,
            String description, String adresse
    ) {
        if (dossierRepository.findByReference(ref).isPresent()) {
            Dossier existing = dossierRepository.findByReference(ref).orElseThrow();
            if (existing.getDescriptionActivite() == null) existing.setDescriptionActivite(description);
            if (existing.getAdresseSiege() == null) existing.setAdresseSiege(adresse);
            dossierRepository.save(existing);
            return;
        }

        Dossier d = new Dossier();
        d.setReference(ref);
        d.setNomEntreprise(nom);
        d.setFormeJuridique(forme);
        d.setStatut(statut);
        d.setRegion(region);
        d.setCapitalMad(capital);
        d.setCapitalBlockageRequired(forme == LegalFormCode.SA
                || (forme != LegalFormCode.AUTO_ENTREPRENEUR && capital.compareTo(new BigDecimal("100000")) > 0));
        d.setRejectionReason(motif);
        d.setEntrepreneur(entrepreneur);
        d.setDescriptionActivite(description);
        d.setAdresseSiege(adresse);
        d.setCreatedAt(Instant.now().minus(daysAgo, ChronoUnit.DAYS));
        d.setUpdatedAt(Instant.now().minus(Math.max(0, daysAgo - 2), ChronoUnit.DAYS));
        if (statut != DossierStatus.BROUILLON) {
            d.setSubmittedAt(Instant.now().minus(Math.max(1, daysAgo - 1), ChronoUnit.DAYS));
        }
        Dossier saved = dossierRepository.save(d);
        List<SuiviEtape> steps = buildSteps(saved);
        steps = suiviEtapeRepository.saveAll(steps);
        if (!steps.isEmpty()) {
            saved.setCurrentStepCode(steps.get(0).getEtapeCode());
            saved.setCurrentStepOrder(steps.get(0).getOrdre());
            saved.setEtapeActuelle(steps.get(0).getLibelle());
        }
        if (statut == DossierStatus.FINALISE) {
            for (SuiviEtape s : steps) {
                s.setStatut(StepStatus.VALIDEE);
                s.setDecidedAt(Instant.now().minus(Math.max(1, daysAgo - 6), ChronoUnit.DAYS));
            }
            suiviEtapeRepository.saveAll(steps);
            saved.setFinalizedAt(Instant.now().minus(Math.max(1, daysAgo - 6), ChronoUnit.DAYS));
            saved.setEtapeActuelle("Procedure finalisee - Entreprise immatriculee");
        }
        dossierRepository.save(saved);
        auditEventRepository.save(new AuditEvent(saved, AuditEventAction.DOSSIER_CREE, ActorType.ENTREPRENEUR,
                entrepreneur, entrepreneur.getPrenom() + " " + entrepreneur.getNom(), null, null,
                "Création du dossier de démonstration " + ref));
        if (statut != DossierStatus.BROUILLON) {
            auditEventRepository.save(new AuditEvent(saved, AuditEventAction.DOSSIER_SOUMIS, ActorType.ENTREPRENEUR,
                    entrepreneur, entrepreneur.getPrenom() + " " + entrepreneur.getNom(), null, null,
                    "Soumission du dossier"));
        }
        if (statut == DossierStatus.FINALISE) {
            auditEventRepository.save(new AuditEvent(saved, AuditEventAction.DOSSIER_FINALISE, ActorType.SYSTEME,
                    null, "Système", null, null, "Immatriculation finalisée"));
        }
    }

    private void positionDossier(String reference, int currentOrder, DossierStatus status) {
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null) return;
        List<SuiviEtape> steps = suiviEtapeRepository.findByDossierIdOrderByOrdreAsc(dossier.getId());
        if (steps.isEmpty()) return;

        for (SuiviEtape step : steps) {
            if (step.getOrdre() < currentOrder) {
                step.setStatut(StepStatus.VALIDEE);
                if (step.getDecidedAt() == null) step.setDecidedAt(Instant.now().minus(3, ChronoUnit.DAYS));
                if (step.getStartedAt() == null) step.setStartedAt(Instant.now().minus(5, ChronoUnit.DAYS));
            } else if (step.getOrdre() == currentOrder) {
                if (status == DossierStatus.A_CORRIGER) {
                    step.setStatut(StepStatus.REJETEE);
                    step.setMotifRejet(dossier.getRejectionReason());
                    step.setDecidedAt(Instant.now().minus(1, ChronoUnit.DAYS));
                } else {
                    step.setStatut(StepStatus.EN_COURS);
                    if (step.getStartedAt() == null) step.setStartedAt(Instant.now().minus(1, ChronoUnit.DAYS));
                }
                dossier.setCurrentStepCode(step.getEtapeCode());
                dossier.setCurrentStepOrder(step.getOrdre());
                dossier.setEtapeActuelle(step.getLibelle());
            } else {
                step.setStatut(StepStatus.EN_ATTENTE);
            }
        }
        suiviEtapeRepository.saveAll(steps);
        dossier.setStatut(status);
        dossierRepository.save(dossier);
    }

    private record Share(String nom, String prenom, String cin, long parts, String pct, String apport) {}

    private void enrichCompanyDossier(String reference, String description, String adresse,
                                      BigDecimal nominal, long totalParts, List<Share> shares, boolean withGerantAssocie) {
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null || dossier.getFormeJuridique() == LegalFormCode.AUTO_ENTREPRENEUR) return;

        dossier.setDescriptionActivite(description);
        dossier.setAdresseSiege(adresse);
        dossier.setValeurNominalePart(nominal);
        dossier.setNombreTotalParts(totalParts);
        dossierRepository.save(dossier);

        if (associeRepository.findByDossierId(dossier.getId()).isEmpty()) {
            Associe first = null;
            for (Share share : shares) {
                Associe associe = new Associe(dossier, share.nom(), share.prenom(), share.cin(),
                        "Marocaine", adresse, share.parts(), new BigDecimal(share.apport()), new BigDecimal(share.pct()));
                associe = associeRepository.save(associe);
                if (first == null) first = associe;
            }
            if (withGerantAssocie && first != null && gerantRepository.findByDossierId(dossier.getId()).isEmpty()) {
                Gerant gerant = new Gerant(dossier, first, true, first.getNom(), first.getPrenom(),
                        first.getCinOuPasseport(), first.getNationalite(), first.getAdresse(),
                        ModeNominationGerant.STATUTAIRE, "Indéterminée",
                        "Pouvoirs de représentation et de gestion courante.");
                gerantRepository.save(gerant);
            }
        }
    }

    private void fillDocumentsAndReviews() {
        Utilisateur cri = utilisateurRepository.findByEmail("khadija.berrada@cri.ma").orElse(null);
        Utilisateur ompic = utilisateurRepository.findByEmail("nadia.elfassi@ompic.ma").orElse(null);
        Utilisateur fatima = utilisateurRepository.findByEmail("fatima.elalami@cri.ma").orElse(null);

        ensureDocs("FND-2025-04821", List.of("CIN", "JUSTIFICATIF_SIEGE", "STATUTS_SIGNES",
                "FORMULAIRE_UNIQUE", "PV_NOMINATION_GERANT"), DocumentReviewStatus.CONFORME, cri, null);
        markGenerated("FND-2025-04821", "STATUTS_SIGNES");

        ensureDocs("FND-2026-01002", List.of("CIN", "JUSTIFICATIF_SIEGE", "STATUTS_SIGNES",
                "FORMULAIRE_UNIQUE", "PV_NOMINATION_GERANT", "ATTESTATION_BLOCAGE_CAPITAL"),
                DocumentReviewStatus.A_VERIFIER, fatima, "JUSTIFICATIF_SIEGE");

        ensureDocs("FND-2026-01003", List.of("CIN", "JUSTIFICATIF_SIEGE", "STATUTS_SIGNES", "FORMULAIRE_UNIQUE"),
                DocumentReviewStatus.CONFORME, cri, null);

        ensureDocs("FND-2025-04850", List.of("CIN", "JUSTIFICATIF_SIEGE"), DocumentReviewStatus.A_VERIFIER, ompic, null);
        ensureDocs("FND-2025-04812", List.of("CIN", "JUSTIFICATIF_SIEGE", "STATUTS_SIGNES",
                "FORMULAIRE_UNIQUE", "ATTESTATION_BLOCAGE_CAPITAL"),
                DocumentReviewStatus.A_VERIFIER, cri, "ATTESTATION_BLOCAGE_CAPITAL");
        ensureDocs("FND-2026-02016", List.of("CIN", "JUSTIFICATIF_SIEGE", "STATUTS_SIGNES", "FORMULAIRE_UNIQUE"),
                DocumentReviewStatus.A_VERIFIER, null, null);
        ensureDocs("FND-2026-02015", List.of("CIN", "JUSTIFICATIF_SIEGE"), DocumentReviewStatus.A_VERIFIER, null, null);
        ensureDocs("FND-2026-02014", List.of("CIN"), DocumentReviewStatus.A_VERIFIER, null, null);
        ensureDocs("FND-2026-01001", List.of("CIN"), DocumentReviewStatus.A_VERIFIER, null, null);
    }

    private void ensureDocs(String reference, List<String> types, DocumentReviewStatus defaultStatus,
                            Utilisateur reviewer, String nonConformeType) {
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null) return;
        for (String type : types) {
            DocumentEntity document = documentRepository
                    .findFirstByDossierIdAndDocumentTypeCodeOrderByUploadedAtDesc(dossier.getId(), type)
                    .orElseGet(() -> createPdf(dossier, type, DocumentSource.UPLOADED));
            if (type.equals(nonConformeType)) {
                document.setReviewStatus(DocumentReviewStatus.NON_CONFORME);
                document.setReviewComment(dossier.getRejectionReason() != null
                        ? dossier.getRejectionReason()
                        : "Pièce non conforme — à remplacer.");
                document.setReviewedByAgent(reviewer);
                document.setReviewedAt(Instant.now().minus(1, ChronoUnit.DAYS));
            } else if (document.getReviewStatus() == DocumentReviewStatus.A_VERIFIER && defaultStatus != DocumentReviewStatus.A_VERIFIER) {
                document.setReviewStatus(defaultStatus);
                document.setReviewedByAgent(reviewer);
                document.setReviewedAt(Instant.now().minus(2, ChronoUnit.DAYS));
                document.setReviewComment(defaultStatus == DocumentReviewStatus.CONFORME ? "Pièce conforme." : null);
            }
            documentRepository.save(document);
        }
    }

    private void markGenerated(String reference, String type) {
        dossierRepository.findByReference(reference).ifPresent(dossier ->
                documentRepository.findFirstByDossierIdAndDocumentTypeCodeOrderByUploadedAtDesc(dossier.getId(), type)
                        .ifPresent(doc -> {
                            doc.setSource(DocumentSource.GENERATED);
                            documentRepository.save(doc);
                        }));
    }

    private void fillPayments() {
        confirmPayment("FND-2025-04821", "PAY-DEMO-4821", "**** 1111");
        confirmPayment("FND-2025-04836", "PAY-DEMO-4836", "**** 4444");
        confirmPayment("FND-2025-04812", "PAY-DEMO-4812", "**** 1111");
        confirmPayment("FND-2025-04850", "PAY-DEMO-4850", "**** 1111");
        confirmPayment("FND-2026-01002", "PAY-DEMO-1002", "**** 1111");
        confirmPayment("FND-2026-01003", "PAY-DEMO-1003", "**** 1111");
        confirmPayment("FND-2026-02015", "PAY-DEMO-2015", "**** 1111");
        confirmPayment("FND-2026-02016", "PAY-DEMO-2016", "**** 5555");
        confirmPayment("FND-2026-02021", "PAY-DEMO-2021", "**** 1111");
        pendingPayment("FND-2025-04862", "PAY-DEMO-4862");
    }

    private void confirmPayment(String reference, String simRef, String masked) {
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null || dossier.getFormeJuridique() == LegalFormCode.AUTO_ENTREPRENEUR) return;
        if (paiementRepository.findByReferenceSimulation(simRef).isPresent()) return;
        List<SuiviEtape> steps = suiviEtapeRepository.findByDossierIdOrderByOrdreAsc(dossier.getId());
        SuiviEtape ompic = steps.stream().filter(s -> "CERTIFICAT_NEGATIF".equals(s.getEtapeCode())).findFirst().orElse(null);
        Paiement p = new Paiement();
        p.setDossier(dossier);
        p.setSuiviEtape(ompic);
        p.setMontantMad(new BigDecimal("232.76"));
        p.setReferenceSimulation(simRef);
        p.setStatut(PaymentStatus.CONFIRME);
        p.setMethode("CARTE_BANCAIRE_SIMULEE");
        p.setNumeroCarteMasque(masked);
        p.setConfirmedAt(Instant.now().minus(2, ChronoUnit.DAYS));
        paiementRepository.save(p);
        auditEventRepository.save(new AuditEvent(dossier, AuditEventAction.PAIEMENT_CONFIRME, ActorType.ENTREPRENEUR,
                dossier.getEntrepreneur(),
                dossier.getEntrepreneur().getPrenom() + " " + dossier.getEntrepreneur().getNom(),
                ompic != null ? ompic.getId() : null, null, "Paiement simulé du certificat négatif — " + simRef));
    }

    private void pendingPayment(String reference, String simRef) {
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null || paiementRepository.findByReferenceSimulation(simRef).isPresent()) return;
        List<SuiviEtape> steps = suiviEtapeRepository.findByDossierIdOrderByOrdreAsc(dossier.getId());
        SuiviEtape ompic = steps.stream().filter(s -> "CERTIFICAT_NEGATIF".equals(s.getEtapeCode())).findFirst().orElse(null);
        Paiement p = new Paiement();
        p.setDossier(dossier);
        p.setSuiviEtape(ompic);
        p.setMontantMad(new BigDecimal("232.76"));
        p.setReferenceSimulation(simRef);
        p.setStatut(PaymentStatus.EN_ATTENTE);
        p.setMethode("CARTE_BANCAIRE_SIMULEE");
        paiementRepository.save(p);
    }

    private void fillNotifications() {
        notifyOnce("aya.mansouri@gmail.com", "FND-2025-04821",
                "Étape CRI en cours", "Votre dossier Atlas Studio est actuellement contrôlé au guichet unique CRI.",
                NotificationType.ETAPE_VALIDEE, false);
        notifyOnce("aya.mansouri@gmail.com", "FND-2026-01002",
                "Correction demandée", "Le CRI a rejeté une pièce du dossier Olive Tech. Motif : justificatif de siège illisible.",
                NotificationType.ETAPE_REJETEE, false);
        notifyOnce("aya.mansouri@gmail.com", "FND-2026-01003",
                "Entreprise immatriculée", "Félicitations, Pixel Atlas est finalisé. Conservez vos documents d'immatriculation.",
                NotificationType.DOSSIER_FINALISE, true);
        notifyOnce("aya.mansouri@gmail.com", "FND-2025-04821",
                "Paiement confirmé", "Le paiement de 232,76 MAD pour le certificat négatif a été confirmé.",
                NotificationType.PAIEMENT_CONFIRME, true);
        notifyOnce("youssef.amrani@gmail.com", "FND-2025-04812",
                "Dossier à corriger", "Attestation de blocage du capital non conforme. Merci de déposer une nouvelle pièce.",
                NotificationType.ETAPE_REJETEE, false);
        notifyOnce("mehdi.tazi@gmail.com", "FND-2025-04850",
                "Dossier soumis", "MedTech Solutions a été transmis à l'OMPIC pour le certificat négatif.",
                NotificationType.DOSSIER_SOUMIS, false);
        notifyOnce("fatima.elalami@cri.ma", "FND-2026-01002",
                "Dossier resoumis après correction", "Olive Tech est de retour dans la file CRI après rejet.",
                NotificationType.INFO, false);
    }

    private void notifyOnce(String email, String dossierRef, String titre, String body,
                            NotificationType type, boolean read) {
        Utilisateur user = utilisateurRepository.findByEmail(email).orElse(null);
        Dossier dossier = dossierRepository.findByReference(dossierRef).orElse(null);
        if (user == null || dossier == null) return;
        boolean exists = notificationRepository.findByUtilisateurIdOrderByCreatedAtDesc(user.getId(),
                org.springframework.data.domain.PageRequest.of(0, 50)).getContent()
                .stream().anyMatch(n -> titre.equals(n.getTitre()) && n.getDossier() != null
                        && dossier.getId().equals(n.getDossier().getId()));
        if (exists) return;
        NotificationEntity n = new NotificationEntity();
        n.setUtilisateur(user);
        n.setDossier(dossier);
        n.setTitre(titre);
        n.setBody(body);
        n.setChannel(NotificationChannel.IN_APP);
        n.setType(type);
        n.setRead(read);
        if (read) n.setReadAt(Instant.now().minus(1, ChronoUnit.DAYS));
        notificationRepository.save(n);
    }

    private void fillClaimsAndHistory() {
        Utilisateur khadija = utilisateurRepository.findByEmail("khadija.berrada@cri.ma").orElse(null);
        Utilisateur fatima = utilisateurRepository.findByEmail("fatima.elalami@cri.ma").orElse(null);
        claimCurrent("FND-2025-04821", khadija);
        claimCurrent("FND-2026-01002", fatima);

        assignValidatedAgent("FND-2025-04821", khadija);
        assignValidatedAgent("FND-2026-01002", fatima);
        assignValidatedAgent("FND-2026-01003", khadija);
        assignDecisionOnCurrent("FND-2026-01002", fatima);
    }

    private void assignDecisionOnCurrent(String reference, Utilisateur agent) {
        if (agent == null) return;
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null) return;
        suiviEtapeRepository.findByDossierIdOrderByOrdreAsc(dossier.getId()).stream()
                .filter(s -> s.getStatut() == StepStatus.REJETEE)
                .forEach(s -> {
                    s.setAgent(agent);
                    if (s.getDecidedAt() == null) s.setDecidedAt(Instant.now().minus(1, ChronoUnit.DAYS));
                    suiviEtapeRepository.save(s);
                    auditEventRepository.save(new AuditEvent(dossier, AuditEventAction.ETAPE_REJETEE, ActorType.AGENT,
                            agent, agent.getPrenom() + " " + agent.getNom(), s.getId(),
                            dossier.getRejectionReason(), "Rejet de démonstration — " + s.getLibelle()));
                });
    }

    private void assignValidatedAgent(String reference, Utilisateur agent) {
        if (agent == null) return;
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null) return;
        suiviEtapeRepository.findByDossierIdOrderByOrdreAsc(dossier.getId()).stream()
                .filter(s -> s.getStatut() == StepStatus.VALIDEE && s.getActionOwner() == ActorType.AGENT)
                .forEach(s -> {
                    if (s.getAgent() == null) {
                        s.setAgent(s.getOrganismeCode() != null && s.getOrganismeCode().equalsIgnoreCase(agent.getOrganisme())
                                ? agent : s.getAgent());
                    }
                    if (s.getAgent() == null && "CRI".equalsIgnoreCase(s.getOrganismeCode())) {
                        s.setAgent(agent);
                    }
                    if (s.getDecidedAt() == null) s.setDecidedAt(Instant.now().minus(2, ChronoUnit.DAYS));
                    suiviEtapeRepository.save(s);
                });
    }

    private void claimCurrent(String reference, Utilisateur agent) {
        if (agent == null) return;
        Dossier dossier = dossierRepository.findByReference(reference).orElse(null);
        if (dossier == null) return;
        suiviEtapeRepository.findByDossierIdOrderByOrdreAsc(dossier.getId()).stream()
                .filter(s -> s.getStatut() == StepStatus.EN_COURS || s.getStatut() == StepStatus.REJETEE)
                .findFirst()
                .ifPresent(step -> {
                    if (step.getClaimedByAgent() == null) {
                        step.setClaimedByAgent(agent);
                        step.setClaimedAt(Instant.now().minus(6, ChronoUnit.HOURS));
                        suiviEtapeRepository.save(step);
                    }
                });
    }

    private void seedDemoWorkflowVersions() {
        if (!workflowVersionRepository.existsByFormeJuridiqueAndNumeroVersion(LegalFormCode.SARL, "1.1-demo")) {
            WorkflowVersion draft = new WorkflowVersion();
            draft.setFormeJuridique(LegalFormCode.SARL);
            draft.setNumeroVersion("1.1-demo");
            draft.setStatut(WorkflowStatus.BROUILLON);
            draft.setDescription("Proposition DEMO : délai CRI ramené à 1 jour, sans impact sur les dossiers en cours (RG14).");
            draft = workflowVersionRepository.save(draft);
            copySocietySteps(draft);
        }
        if (!workflowVersionRepository.existsByFormeJuridiqueAndNumeroVersion(LegalFormCode.SARL, "0.9")) {
            WorkflowVersion archived = new WorkflowVersion();
            archived.setFormeJuridique(LegalFormCode.SARL);
            archived.setNumeroVersion("0.9");
            archived.setStatut(WorkflowStatus.ARCHIVEE);
            archived.setDescription("Ancienne version SARL archivée — conservée pour l'historique admin.");
            archived = workflowVersionRepository.save(archived);
            copySocietySteps(archived);
        }
    }

    private void copySocietySteps(WorkflowVersion wf) {
        addEtape(wf, 1, "CERTIFICAT_NEGATIF", "Réservation du nom / certificat négatif", "OMPIC", "OMPIC", new BigDecimal("232.76"), "24-48 h", null, true, false);
        addEtape(wf, 2, "REDACTION_STATUTS", "Rédaction, signature et légalisation des statuts", null, "Entrepreneur", BigDecimal.ZERO, "1 jour", null, true, false);
        addEtape(wf, 3, "BLOCAGE_CAPITAL", "Blocage du capital social", null, "Banque partenaire externe", BigDecimal.ZERO, "1-2 jours", "SARL dont capital > 100 000 MAD", false, true);
        addEtape(wf, 4, "DEPOT_CRI", "Dépôt et contrôle au guichet unique", "CRI", "CRI", BigDecimal.ZERO, "1 jour", null, true, false);
        addEtape(wf, 5, "REGISTRE_COMMERCE", "Immatriculation au Registre de Commerce", "TRIBUNAL", "Tribunal de commerce", BigDecimal.ZERO, "3 jours", null, true, false);
        addEtape(wf, 6, "IDENTIFIANT_FISCAL", "Attribution de l'identifiant fiscal", "DGI", "DGI", BigDecimal.ZERO, "2 jours", null, true, false);
        addEtape(wf, 7, "AFFILIATION_CNSS", "Affiliation CNSS", "CNSS", "CNSS", BigDecimal.ZERO, "1 jour", null, true, false);
        addEtape(wf, 8, "PUBLICATION_LEGALE", "Publication légale", "JOURNAL", "Journal d'annonces légales", BigDecimal.ZERO, "2 jours", null, true, false);
    }

    private void addEtape(WorkflowVersion wf, int ordre, String code, String libelle, String orgCode, String orgLabel,
                          BigDecimal frais, String delai, String condition, boolean obligatoire, boolean externe) {
        EtapeWorkflow e = new EtapeWorkflow();
        e.setWorkflowVersion(wf);
        e.setOrdre(ordre);
        e.setCode(code);
        e.setLibelle(libelle);
        e.setOrganismeCode(orgCode);
        e.setOrganismeLibelle(orgLabel);
        e.setFraisMad(frais);
        e.setDelaiIndicatif(delai);
        e.setConditionApplication(condition);
        e.setObligatoire(obligatoire);
        e.setExterne(externe);
        etapeWorkflowRepository.save(e);
    }

    private List<SuiviEtape> buildSteps(Dossier dossier) {
        java.util.ArrayList<SuiviEtape> steps = new java.util.ArrayList<>();
        if (dossier.getFormeJuridique() == LegalFormCode.AUTO_ENTREPRENEUR) {
            steps.add(createStep(dossier, "VERIFICATION_ELIGIBILITE", "Verification de l'eligibilite au statut Auto-Entrepreneur", 1, ActorType.AGENT, "CRI", BigDecimal.ZERO, false, 1));
            steps.add(createStep(dossier, "FORMULAIRE_INSCRIPTION", "Depot du formulaire RNAE et justificatifs", 2, ActorType.ENTREPRENEUR, null, BigDecimal.ZERO, false, 1));
            steps.add(createStep(dossier, "VALIDATION_POSTE_MAROC", "Validation d'identite en agence et conformite", 3, ActorType.AGENT, "CRI", BigDecimal.ZERO, false, 2));
            steps.add(createStep(dossier, "DELIVRANCE_CARTE", "Attribution identifiant fiscal et delivrance de la carte", 4, ActorType.AGENT, "DGI", BigDecimal.ZERO, false, 2));
        } else {
            steps.add(createStep(dossier, "CERTIFICAT_NEGATIF", "Reservation du nom / Certificat negatif (OMPIC)", 1, ActorType.AGENT, "OMPIC", new BigDecimal("232.76"), true, 2));
            steps.add(createStep(dossier, "REDACTION_STATUTS", "Redaction, signature et legalisation des statuts", 2, ActorType.ENTREPRENEUR, "CRI", BigDecimal.ZERO, false, 1));
            SuiviEtape step3 = createStep(dossier, "BLOCAGE_CAPITAL", "Blocage du capital social (Banque externe)", 3, ActorType.ENTREPRENEUR, null, BigDecimal.ZERO, false, 2);
            if (!dossier.isCapitalBlockageRequired()) {
                step3.setStatut(StepStatus.VALIDEE);
                step3.setDecidedAt(Instant.now());
            }
            steps.add(step3);
            steps.add(createStep(dossier, "DEPOT_CRI", "Depot et controle au guichet unique (CRI)", 4, ActorType.AGENT, "CRI", BigDecimal.ZERO, false, 2));
            steps.add(createStep(dossier, "REGISTRE_COMMERCE", "Immatriculation au Registre de Commerce (Tribunal)", 5, ActorType.AGENT, "TRIBUNAL", BigDecimal.ZERO, false, 3));
            steps.add(createStep(dossier, "IDENTIFIANT_FISCAL", "Attribution Identifiant Fiscal & Taxe Professionnelle (DGI)", 6, ActorType.AGENT, "DGI", BigDecimal.ZERO, false, 2));
            steps.add(createStep(dossier, "AFFILIATION_CNSS", "Affiliation a la securite sociale (CNSS)", 7, ActorType.AGENT, "CNSS", BigDecimal.ZERO, false, 1));
            steps.add(createStep(dossier, "PUBLICATION_LEGALE", "Publication legale au Journal d'Annonces Legales & BO", 8, ActorType.AGENT, "JOURNAL", BigDecimal.ZERO, false, 2));
        }
        SuiviEtape first = steps.get(0);
        first.setStatut(StepStatus.EN_COURS);
        first.setStartedAt(Instant.now());
        return steps;
    }

    private SuiviEtape createStep(Dossier dossier, String code, String libelle, int ordre, ActorType owner,
                                  String organisme, BigDecimal frais, boolean paymentRequired, int days) {
        SuiviEtape s = new SuiviEtape();
        s.setDossier(dossier);
        s.setEtapeCode(code);
        s.setLibelle(libelle);
        s.setOrdre(ordre);
        s.setActionOwner(owner);
        s.setOrganismeCode(organisme);
        s.setStatut(StepStatus.EN_ATTENTE);
        s.setFraisMad(frais);
        s.setPaymentRequired(paymentRequired);
        s.setIndicativeDurationDays(days);
        return s;
    }

    private DocumentEntity createPdf(Dossier dossier, String documentType, DocumentSource source) {
        String fileName = documentType.toLowerCase() + "_demo.pdf";
        String storedFileName = documentType + "_" + UUID.randomUUID() + ".pdf";
        Path targetDirectory = Paths.get(uploadBaseDir, "dossiers", dossier.getId().toString()).toAbsolutePath().normalize();
        Path targetFile = targetDirectory.resolve(storedFileName);
        try {
            Files.createDirectories(targetDirectory);
            try (PDDocument pdf = new PDDocument()) {
                PDPage page = new PDPage();
                pdf.addPage(page);
                try (PDPageContentStream content = new PDPageContentStream(pdf, page)) {
                    content.beginText();
                    content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD), 14);
                    content.newLineAtOffset(52, 740);
                    content.showText("FOUNDLY - DOCUMENT DE DEMONSTRATION");
                    content.newLineAtOffset(0, -28);
                    content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 11);
                    content.showText("Dossier : " + dossier.getReference());
                    content.newLineAtOffset(0, -18);
                    content.showText("Entreprise : " + (dossier.getNomEntreprise() == null ? "-" : dossier.getNomEntreprise()));
                    content.newLineAtOffset(0, -18);
                    content.showText("Piece : " + documentType);
                    content.endText();
                }
                pdf.save(targetFile.toFile());
            }
        } catch (IOException exception) {
            throw new IllegalStateException("Impossible de créer le document de démonstration " + fileName, exception);
        }

        DocumentEntity document = new DocumentEntity();
        document.setDossier(dossier);
        document.setDocumentTypeCode(documentType);
        document.setOriginalFileName(fileName);
        document.setStoredFileName(storedFileName);
        document.setMimeType("application/pdf");
        document.setFileSize(targetFile.toFile().length());
        document.setSource(source);
        document.setFilePath(targetFile.toString());
        document.setUploadedBy(dossier.getEntrepreneur());
        document.setNote("Pièce de démonstration pré-chargée pour la soutenance.");
        return documentRepository.save(document);
    }
}
