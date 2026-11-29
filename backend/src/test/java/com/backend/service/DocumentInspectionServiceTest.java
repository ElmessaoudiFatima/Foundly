package com.backend.service;

import com.backend.entity.DocumentEntity;
import com.backend.entity.Dossier;
import com.backend.entity.Utilisateur;
import com.backend.enums.DocumentReviewStatus;
import com.backend.exception.InvalidFileException;
import com.backend.repository.DocumentRepository;
import com.backend.service.impl.DocumentInspectionService;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DocumentInspectionServiceTest {

    @Mock
    private DocumentRepository documentRepository;

    private DocumentInspectionService service;
    private Dossier dossier;

    @BeforeEach
    void setUp() {
        service = new DocumentInspectionService(documentRepository);
        Utilisateur entrepreneur = new Utilisateur();
        entrepreneur.setNom("BENALI");
        entrepreneur.setPrenom("AYA");
        entrepreneur.setCin("AB123456");
        dossier = new Dossier();
        dossier.setId(UUID.randomUUID());
        dossier.setEntrepreneur(entrepreneur);
        dossier.setNomEntreprise("FOUNDLY");
        dossier.setAdresseSiege("12 rue des Orangers Casablanca");
        dossier.setCapitalMad(new BigDecimal("150000"));
        lenient().when(documentRepository.findFirstByDossierIdAndContentHash(eq(dossier.getId()), any()))
                .thenReturn(Optional.empty());
    }

    @Test
    @DisplayName("Une image quelconque déposée comme CIN est refusée")
    void rejectsArbitraryImageAsCin() {
        assertThatThrownBy(() -> service.inspect(pdf("LOGO ODOO APPLICATION"), "1-ODOO.pdf", "CIN", dossier, null, null))
                .isInstanceOf(InvalidFileException.class)
                .hasMessage("Le contenu reconnu ne correspond pas à la pièce demandée.");
    }

    @Test
    @DisplayName("Une CIN lisible et cohérente est acceptée")
    void acceptsMatchingCin() {
        DocumentInspectionService.Inspection inspection = service.inspect(
                pdf("CARTE NATIONALE D IDENTITE ROYAUME DU MAROC AB123456 AYA BENALI"),
                "cin.pdf", "CIN", dossier, null, null);

        assertThat(inspection.reviewStatus()).isEqualTo(DocumentReviewStatus.A_VERIFIER);
        assertThat(inspection.reviewComment()).isNull();
    }

    @Test
    @DisplayName("Le numéro et le nom extraits sont comparés au formulaire")
    void flagsIdentityMismatch() {
        DocumentInspectionService.Inspection inspection = service.inspect(
                pdf("CARTE NATIONALE D IDENTITE ROYAUME DU MAROC AB999999 KARIM TAZI"),
                "cin.pdf", "CIN", dossier, null, null);

        assertThat(inspection.reviewStatus()).isEqualTo(DocumentReviewStatus.NON_CONFORME);
        assertThat(inspection.reviewComment()).contains("Le numéro lu sur la pièce ne correspond pas à celui du formulaire.");
        assertThat(inspection.reviewComment()).contains("Le nom lu sur la pièce ne correspond pas au formulaire.");
    }

    @Test
    @DisplayName("Une pièce expirée est signalée")
    void flagsExpiredDocument() {
        DocumentInspectionService.Inspection inspection = service.inspect(
                pdf("CARTE NATIONALE D IDENTITE ROYAUME DU MAROC AB123456 AYA BENALI valable jusqu au 01/01/2020"),
                "cin.pdf", "CIN", dossier, null, null);

        assertThat(inspection.reviewStatus()).isEqualTo(DocumentReviewStatus.NON_CONFORME);
        assertThat(inspection.reviewComment()).contains("La pièce semble expirée.");
    }

    @Test
    @DisplayName("Une image trop petite est refusée comme illisible")
    void rejectsUnreadableImage() throws Exception {
        BufferedImage image = new BufferedImage(40, 40, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);

        assertThatThrownBy(() -> service.inspect(out.toByteArray(), "flou.png", "CIN", dossier, null, null))
                .isInstanceOf(InvalidFileException.class)
                .hasMessage("Ce document est illisible : image trop petite, floue ou vide.");
    }

    @Test
    @DisplayName("Le même fichier déposé pour une autre pièce est refusé")
    void rejectsDuplicateAcrossDocumentTypes() {
        byte[] content = pdf("CARTE NATIONALE D IDENTITE ROYAUME DU MAROC AB123456 AYA BENALI");
        DocumentEntity previous = new DocumentEntity();
        previous.setDocumentTypeCode("JUSTIFICATIF_SIEGE");
        when(documentRepository.findFirstByDossierIdAndContentHash(eq(dossier.getId()), any()))
                .thenReturn(Optional.of(previous));

        assertThatThrownBy(() -> service.inspect(content, "cin.pdf", "CIN", dossier, null, null))
                .isInstanceOf(InvalidFileException.class)
                .hasMessage("Ce fichier est déjà déposé pour un autre justificatif de ce dossier.");
    }

    @Test
    @DisplayName("L'adresse, le nom de société et le capital sont comparés au formulaire")
    void comparesOtherDocumentsWithForm() {
        DocumentInspectionService.Inspection address = service.inspect(
                pdf("CONTRAT DE BAIL LOYER DOMICILIATION A TANGER"),
                "bail.pdf", "JUSTIFICATIF_SIEGE", dossier, null, null);
        DocumentInspectionService.Inspection capital = service.inspect(
                pdf("ATTESTATION BANCAIRE BLOCAGE DEPOT DE FONDS FOUNDLY 50000"),
                "banque.pdf", "ATTESTATION_BLOCAGE_CAPITAL", dossier, null, null);
        DocumentInspectionService.Inspection statuts = service.inspect(
                pdf("STATUTS OBJET SOCIAL ASSEMBLEE ASSOCIE FOUNDLY"),
                "statuts.pdf", "STATUTS_SIGNES", dossier, null, null);

        assertThat(address.reviewComment()).contains("L'adresse lue sur la pièce ne correspond pas à celle du formulaire.");
        assertThat(capital.reviewComment()).contains("Le montant lu sur la pièce ne correspond pas au capital du formulaire.");
        assertThat(statuts.reviewStatus()).isEqualTo(DocumentReviewStatus.A_VERIFIER);
        assertThat(statuts.reviewComment()).isNull();
    }

    private byte[] pdf(String text) {
        try (PDDocument document = new PDDocument()) {
            PDPage page = new PDPage();
            document.addPage(page);
            try (PDPageContentStream stream = new PDPageContentStream(document, page)) {
                stream.beginText();
                stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                stream.newLineAtOffset(50, 700);
                stream.showText(text);
                stream.endText();
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.save(out);
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
