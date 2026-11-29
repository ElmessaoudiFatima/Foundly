package com.backend.service.impl;

import com.backend.entity.Associe;
import com.backend.entity.DocumentEntity;
import com.backend.entity.Dossier;
import com.backend.entity.Gerant;
import com.backend.enums.DocumentReviewStatus;
import com.backend.exception.InvalidFileException;
import com.backend.repository.DocumentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Contrôle le contenu d'une pièce avant son acceptation :
 * doublon, lisibilité, type reconnu, cohérence avec le formulaire et validité.
 */
@Service
public class DocumentInspectionService {

    private static final Logger log = LoggerFactory.getLogger(DocumentInspectionService.class);
    private static final Pattern CIN_TOKEN = Pattern.compile("\\b([A-Z]{1,2}\\d{4,8})\\b");
    private static final Pattern EXPIRY_CONTEXT = Pattern.compile(
            "(expir|valable jusqu|fin de valid|validite|date d'expiration|صالحة|انتهاء).{0,24}(\\d{2})[./-](\\d{2})[./-](\\d{4})",
            Pattern.CASE_INSENSITIVE | Pattern.DOTALL);

    private static final Set<String> ADDRESS_STOPWORDS = Set.of(
            "RUE", "AVENUE", "BOULEVARD", "QUARTIER", "APPARTEMENT", "IMMEUBLE", "NUMERO", "MAROC", "VILLE");

    private static final Map<String, List<String>> KEYWORDS = Map.of(
            "CIN", List.of("CARTE NATIONALE", "ROYAUME DU MAROC", "IDENTITE", "NATIONALE", "MAROC", "بطاقة التعريف"),
            "JUSTIFICATIF_SIEGE", List.of("BAIL", "DOMICILIATION", "CONTRAT DE LOCATION", "LOYER", "توطين"),
            "STATUTS_SIGNES", List.of("STATUTS", "OBJET SOCIAL", "ASSEMBLEE", "ASSOCIE"),
            "ATTESTATION_BLOCAGE_CAPITAL", List.of("BLOCAGE", "ATTESTATION BANCAIRE", "DEPOT DE FONDS"),
            "CERTIFICAT_NEGATIF", List.of("CERTIFICAT NEGATIF", "OMPIC"),
            "FORMULAIRE_UNIQUE", List.of("FORMULAIRE UNIQUE", "CENTRE REGIONAL", "RNAE", "AUTO-ENTREPRENEUR"),
            "PV_NOMINATION_GERANT", List.of("PROCES-VERBAL", "NOMINATION", "GERANCE"),
            "ATTESTATION_PARUTION", List.of("ANNONCE LEGALE", "PARUTION", "JOURNAL")
    );

    private final DocumentRepository documentRepository;

    @Value("${foundly.tesseract.path:}")
    private String configuredExecutable;

    @Value("${foundly.tesseract.data-dir:}")
    private String configuredDataDir;

    public DocumentInspectionService(DocumentRepository documentRepository) {
        this.documentRepository = documentRepository;
    }

    public Inspection inspect(byte[] content, String filename, String declaredType,
                              Dossier dossier, Associe associe, Gerant gerant) {
        String hash = sha256(content);
        rejectDuplicate(dossier.getId(), declaredType, hash);
        rejectIfUnreadable(content, filename);

        String text = extractText(content, filename);
        String normalized = normalize(text);
        rejectIfWrongType(declaredType, normalized);

        List<String> warnings = new ArrayList<>();
        compareWithForm(declaredType, normalized, dossier, associe, gerant, warnings);
        if (isExpired(text)) {
            warnings.add("La pièce semble expirée.");
        }

        DocumentReviewStatus status = warnings.isEmpty()
                ? DocumentReviewStatus.A_VERIFIER
                : DocumentReviewStatus.NON_CONFORME;
        String comment = warnings.isEmpty() ? null : String.join(" ", warnings);
        return new Inspection(hash, status, comment);
    }

    private void rejectDuplicate(UUID dossierId, String declaredType, String hash) {
        Optional<DocumentEntity> existing = documentRepository.findFirstByDossierIdAndContentHash(dossierId, hash);
        if (existing.isEmpty()) {
            return;
        }
        String previousType = existing.get().getDocumentTypeCode();
        if (previousType != null && !previousType.equalsIgnoreCase(declaredType)) {
            throw new InvalidFileException("Ce fichier est déjà déposé pour un autre justificatif de ce dossier.");
        }
        throw new InvalidFileException("Ce fichier est déjà déposé pour cette pièce.");
    }

    private void rejectIfUnreadable(byte[] content, String filename) {
        String ext = extension(filename);
        if ("pdf".equals(ext)) {
            if (!canOpenPdf(content)) {
                throw new InvalidFileException("Le fichier est illisible ou corrompu.");
            }
            return;
        }
        BufferedImage image = readImage(content);
        if (image == null) {
            throw new InvalidFileException("Le fichier est illisible ou corrompu.");
        }
        if (image.getWidth() < 480 || image.getHeight() < 320) {
            throw new InvalidFileException("Ce document est illisible : image trop petite, floue ou vide.");
        }
        if (contrast(image) < 12) {
            throw new InvalidFileException("Ce document est illisible : image trop petite, floue ou vide.");
        }
    }

    private void rejectIfWrongType(String declaredType, String normalizedText) {
        String declared = declaredType == null ? "" : declaredType.toUpperCase(Locale.ROOT);
        if (!KEYWORDS.containsKey(declared)) {
            return;
        }
        int declaredScore = score(declared, normalizedText);
        log.info("Contrôle OCR de {} : {} caractère(s), score {}", declared, normalizedText.length(), declaredScore);
        if (declaredScore == 0) {
            throw new InvalidFileException("Le contenu reconnu ne correspond pas à la pièce demandée.");
        }
    }

    private void compareWithForm(String declaredType, String normalizedText, Dossier dossier, Associe associe, Gerant gerant, List<String> warnings) {
        if (normalizedText.isBlank() || declaredType == null) {
            return;
        }
        String declared = declaredType.toUpperCase(Locale.ROOT);
        switch (declared) {
            case "CIN" -> compareIdentity(normalizedText, dossier, associe, gerant, warnings);
            case "JUSTIFICATIF_SIEGE" -> compareAddress(normalizedText, dossier, warnings);
            case "STATUTS_SIGNES", "FORMULAIRE_UNIQUE", "PV_NOMINATION_GERANT", "CERTIFICAT_NEGATIF", "ATTESTATION_PARUTION" ->
                    compareCompanyName(normalizedText, dossier, warnings);
            case "ATTESTATION_BLOCAGE_CAPITAL" -> {
                compareCompanyName(normalizedText, dossier, warnings);
                compareCapital(normalizedText, dossier, warnings);
            }
            default -> {
            }
        }
    }

    private void compareIdentity(String normalizedText, Dossier dossier, Associe associe, Gerant gerant, List<String> warnings) {
        String expectedCin = associe != null ? associe.getCinOuPasseport()
                : gerant != null ? gerant.getCinOuPasseport()
                : dossier.getEntrepreneur() == null ? null : dossier.getEntrepreneur().getCin();
        String expectedNom = associe != null ? associe.getNom()
                : gerant != null ? gerant.getNom()
                : dossier.getEntrepreneur() == null ? null : dossier.getEntrepreneur().getNom();
        String expectedPrenom = associe != null ? associe.getPrenom()
                : gerant != null ? gerant.getPrenom()
                : dossier.getEntrepreneur() == null ? null : dossier.getEntrepreneur().getPrenom();

        if (expectedCin != null && expectedCin.length() >= 4) {
            String cin = normalize(expectedCin).replace(" ", "");
            List<String> found = new ArrayList<>();
            Matcher matcher = CIN_TOKEN.matcher(normalizedText);
            while (matcher.find()) {
                found.add(matcher.group(1));
            }
            if (!found.isEmpty() && found.stream().noneMatch(token -> token.equals(cin))) {
                warnings.add("Le numéro lu sur la pièce ne correspond pas à celui du formulaire.");
            }
        }
        if (expectedNom != null && expectedNom.length() >= 3 && expectedPrenom != null && expectedPrenom.length() >= 3
                && Pattern.compile("[A-Z]{4,}").matcher(normalizedText).find()) {
            String nom = normalize(expectedNom);
            String prenom = normalize(expectedPrenom);
            if (!normalizedText.contains(nom) && !normalizedText.contains(prenom)) {
                warnings.add("Le nom lu sur la pièce ne correspond pas au formulaire.");
            }
        }
    }

    private void compareAddress(String normalizedText, Dossier dossier, List<String> warnings) {
        String address = normalize(dossier.getAdresseSiege());
        List<String> tokens = new ArrayList<>();
        for (String token : address.split("[^A-Z0-9]+")) {
            if (token.length() >= 5 && !ADDRESS_STOPWORDS.contains(token)) {
                tokens.add(token);
            }
        }
        if (tokens.isEmpty()) {
            return;
        }
        boolean found = tokens.stream().anyMatch(normalizedText::contains);
        if (!found) {
            warnings.add("L'adresse lue sur la pièce ne correspond pas à celle du formulaire.");
        }
    }

    private void compareCompanyName(String normalizedText, Dossier dossier, List<String> warnings) {
        String name = normalize(dossier.getNomEntreprise());
        if (name.length() < 3) {
            return;
        }
        if (!normalizedText.contains(name)) {
            warnings.add("Le nom de la société lu sur la pièce ne correspond pas au formulaire.");
        }
    }

    private void compareCapital(String normalizedText, Dossier dossier, List<String> warnings) {
        if (dossier.getCapitalMad() == null || dossier.getCapitalMad().signum() <= 0) {
            return;
        }
        String digits = dossier.getCapitalMad().toBigInteger().toString();
        if (digits.length() < 3) {
            return;
        }
        String compact = normalizedText.replace(" ", "").replace(".", "").replace(",", "");
        if (!compact.contains(digits)) {
            warnings.add("Le montant lu sur la pièce ne correspond pas au capital du formulaire.");
        }
    }

    private boolean isExpired(String rawText) {
        Matcher matcher = EXPIRY_CONTEXT.matcher(normalize(rawText));
        if (!matcher.find()) {
            return false;
        }
        try {
            LocalDate date = LocalDate.parse(
                    matcher.group(2) + "/" + matcher.group(3) + "/" + matcher.group(4),
                    DateTimeFormatter.ofPattern("dd/MM/uuuu"));
            return date.isBefore(LocalDate.now());
        } catch (RuntimeException ex) {
            return false;
        }
    }

    private int score(String type, String text) {
        List<String> words = KEYWORDS.getOrDefault(type, List.of());
        int score = 0;
        for (String word : words) {
            if (text.contains(normalize(word))) {
                score++;
            }
        }
        return score;
    }

    private String extractText(byte[] content, String filename) {
        String ext = extension(filename);
        try {
            if ("pdf".equals(ext)) {
                try (PDDocument document = Loader.loadPDF(content)) {
                    return new PDFTextStripper().getText(document);
                }
            }
            return ocrImage(content, ext);
        } catch (Exception ex) {
            return "";
        }
    }

    private String ocrImage(byte[] content, String extension) {
        Path temp = null;
        try {
            temp = Files.createTempFile("foundly-ocr-", "." + (extension.isBlank() ? "png" : extension));
            Files.write(temp, content);
            String text = runTesseract(temp, "fra");
            if (text.isBlank()) {
                text = runTesseract(temp, "eng");
            }
            return text;
        } catch (Exception ex) {
            return "";
        } finally {
            if (temp != null) {
                try {
                    Files.deleteIfExists(temp);
                } catch (Exception ignored) {
                }
            }
        }
    }

    private String runTesseract(Path image, String languages) throws Exception {
        List<String> command = new ArrayList<>();
        command.add(tesseractExecutable());
        command.add(image.toString());
        command.add("stdout");
        command.add("-l");
        command.add(languages);
        Path dataDir = tessdataDirectory();
        if (dataDir != null && Files.isRegularFile(dataDir.resolve(languages.split("\\+")[0] + ".traineddata"))) {
            command.add("--tessdata-dir");
            command.add(dataDir.toString());
        }
        Process process = new ProcessBuilder(command)
                .redirectErrorStream(true)
                .start();
        boolean finished = process.waitFor(12, TimeUnit.SECONDS);
        String output = new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        if (!finished) {
            process.destroyForcibly();
            return "";
        }
        return process.exitValue() == 0 ? output : "";
    }

    private String tesseractExecutable() {
        if (configuredExecutable != null && !configuredExecutable.isBlank()
                && Files.isRegularFile(Path.of(configuredExecutable))) {
            return configuredExecutable;
        }
        String[] defaults = {
                "C:\\Program Files\\Tesseract-OCR\\tesseract.exe",
                "C:\\Program Files (x86)\\Tesseract-OCR\\tesseract.exe"
        };
        for (String candidate : defaults) {
            if (Files.isRegularFile(Path.of(candidate))) {
                return candidate;
            }
        }
        return "tesseract";
    }

    private Path tessdataDirectory() {
        if (configuredDataDir != null && !configuredDataDir.isBlank()) {
            Path configured = Path.of(configuredDataDir);
            if (Files.isDirectory(configured)) {
                return configured;
            }
        }
        Path local = Path.of("tessdata");
        if (Files.isDirectory(local)) {
            return local.toAbsolutePath();
        }
        Path fromBackend = Path.of("backend", "tessdata");
        if (Files.isDirectory(fromBackend)) {
            return fromBackend.toAbsolutePath();
        }
        return null;
    }

    private boolean canOpenPdf(byte[] content) {
        try (PDDocument document = Loader.loadPDF(content)) {
            return document.getNumberOfPages() > 0;
        } catch (Exception ex) {
            return false;
        }
    }

    private BufferedImage readImage(byte[] content) {
        try {
            return ImageIO.read(new ByteArrayInputStream(content));
        } catch (Exception ex) {
            return null;
        }
    }

    private double contrast(BufferedImage image) {
        int stepX = Math.max(1, image.getWidth() / 40);
        int stepY = Math.max(1, image.getHeight() / 40);
        double sum = 0;
        double sumSquares = 0;
        int count = 0;
        for (int y = 0; y < image.getHeight(); y += stepY) {
            for (int x = 0; x < image.getWidth(); x += stepX) {
                int rgb = image.getRGB(x, y);
                int gray = ((rgb >> 16) & 255) + ((rgb >> 8) & 255) + (rgb & 255);
                gray /= 3;
                sum += gray;
                sumSquares += gray * (double) gray;
                count++;
            }
        }
        if (count == 0) {
            return 0;
        }
        double mean = sum / count;
        return Math.sqrt(Math.max(0, sumSquares / count - mean * mean));
    }

    private String sha256(byte[] content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (Exception ex) {
            throw new InvalidFileException("Le fichier est illisible ou corrompu.");
        }
    }

    private String extension(String filename) {
        if (filename == null || !filename.contains(".")) {
            return "";
        }
        return filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
    }

    private String normalize(String value) {
        if (value == null) {
            return "";
        }
        String upper = value.toUpperCase(Locale.ROOT);
        return upper
                .replace('É', 'E').replace('È', 'E').replace('Ê', 'E').replace('Ë', 'E')
                .replace('À', 'A').replace('Â', 'A')
                .replace('Î', 'I').replace('Ï', 'I')
                .replace('Ô', 'O')
                .replace('Ù', 'U').replace('Û', 'U').replace('Ü', 'U')
                .replace('Ç', 'C');
    }

    public record Inspection(String contentHash, DocumentReviewStatus reviewStatus, String reviewComment) {}
}
