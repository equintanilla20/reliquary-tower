package org.eqdev.server.validation;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.DeckZone;
import org.springframework.stereotype.Component;

/**
 * Validates all official two-commander pairing mechanics:
 * generic {@code Partner}, {@code Partner with <Name>}, {@code Friends forever},
 * {@code Choose a Background} + {@code Background}, and {@code Doctor's companion} + Time Lord Doctor.
 */
@Component
public class CommanderPairingValidator {

    private static final Pattern PARTNER_WITH_ANY = Pattern.compile("\\bpartner\\s+with\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PARTNER_WITH_LINE = Pattern.compile("(?im)^partner\\s+with\\s+([^\\n(]+)");
    private static final Pattern STANDALONE_PARTNER_LINE = Pattern.compile("(?im)^partner(\\s*\\([^)]*\\))?\\s*$");
    private static final Pattern FRIENDS_FOREVER_LINE = Pattern.compile(
        "(?im)^friends\\s+forever(\\s*\\([^)]*\\))?\\s*$"
    );
    private static final Pattern CHOOSE_A_BACKGROUND_TEXT = Pattern.compile(
        "\\bchoose\\s+a\\s+background\\b",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern DOCTORS_COMPANION_TEXT = Pattern.compile(
        "\\bdoctor['’]s\\s+companion\\b",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern LEGENDARY_WORD = Pattern.compile("\\blegendary\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern ENCHANTMENT_WORD = Pattern.compile("\\benchantment\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern BACKGROUND_WORD = Pattern.compile("\\bbackground\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern CREATURE_WORD = Pattern.compile("\\bcreature\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern CHANGELING_WORD = Pattern.compile("\\bchangeling\\b", Pattern.CASE_INSENSITIVE);

    public Optional<DeckViolationResponse> validatePairing(Card first, Card second) {
        if (isValidPair(first, second)) {
            return Optional.empty();
        }
        return Optional.of(DeckViolationResponse.deckLevel(
            ViolationCode.INVALID_COMMANDER_PAIRING,
            String.format(
                "Commanders '%s' and '%s' cannot be paired under Commander pairing rules",
                first != null ? first.getCardName() : "unknown",
                second != null ? second.getCardName() : "unknown"
            ),
            DeckZone.COMMANDER
        ));
    }

    public boolean isValidPair(Card first, Card second) {
        if (first == null || second == null) {
            return false;
        }
        return (hasGenericPartner(first) && hasGenericPartner(second))
            || areMutualPartnerWith(first, second)
            || (hasFriendsForever(first) && hasFriendsForever(second))
            || isValidBackgroundPair(first, second)
            || isValidDoctorCompanionPair(first, second);
    }

    boolean isValidBackgroundPair(Card first, Card second) {
        return (hasChooseABackground(first) && isLegendaryBackground(second))
            || (hasChooseABackground(second) && isLegendaryBackground(first));
    }

    boolean isValidDoctorCompanionPair(Card first, Card second) {
        return (hasDoctorsCompanion(first) && isTimeLordDoctorOnly(second))
            || (hasDoctorsCompanion(second) && isTimeLordDoctorOnly(first));
    }

    boolean hasGenericPartner(Card card) {
        if (card == null) {
            return false;
        }
        String text = card.getCardText();
        if (text != null && PARTNER_WITH_ANY.matcher(text).find()) {
            return false;
        }
        if (hasKeywordToken(card, "partner")) {
            return true;
        }
        return text != null && STANDALONE_PARTNER_LINE.matcher(text).find();
    }

    boolean areMutualPartnerWith(Card first, Card second) {
        Optional<String> firstTarget = extractPartnerWithTarget(first);
        Optional<String> secondTarget = extractPartnerWithTarget(second);
        if (firstTarget.isEmpty() || secondTarget.isEmpty()) {
            return false;
        }
        if (first.getCardName() == null || second.getCardName() == null) {
            return false;
        }
        return firstTarget.get().equalsIgnoreCase(second.getCardName().trim())
            && secondTarget.get().equalsIgnoreCase(first.getCardName().trim());
    }

    Optional<String> extractPartnerWithTarget(Card card) {
        if (card == null || card.getCardText() == null) {
            return Optional.empty();
        }
        Matcher matcher = PARTNER_WITH_LINE.matcher(card.getCardText());
        if (!matcher.find()) {
            return Optional.empty();
        }
        String target = matcher.group(1).trim();
        return target.isEmpty() ? Optional.empty() : Optional.of(target);
    }

    boolean hasFriendsForever(Card card) {
        if (card == null) {
            return false;
        }
        if (hasKeywordToken(card, "friends forever")) {
            return true;
        }
        return card.getCardText() != null && FRIENDS_FOREVER_LINE.matcher(card.getCardText()).find();
    }

    boolean hasChooseABackground(Card card) {
        if (card == null) {
            return false;
        }
        if (hasKeywordToken(card, "choose a background")) {
            return true;
        }
        return card.getCardText() != null && CHOOSE_A_BACKGROUND_TEXT.matcher(card.getCardText()).find();
    }

    boolean isLegendaryBackground(Card card) {
        if (card == null || card.getCardType() == null) {
            return false;
        }
        String frontFace = frontFaceType(card);
        return LEGENDARY_WORD.matcher(frontFace).find()
            && ENCHANTMENT_WORD.matcher(frontFace).find()
            && BACKGROUND_WORD.matcher(frontFace).find();
    }

    boolean hasDoctorsCompanion(Card card) {
        if (card == null) {
            return false;
        }
        if (hasKeywordToken(card, "doctor's companion") || hasKeywordToken(card, "doctor’s companion")) {
            return true;
        }
        return card.getCardText() != null && DOCTORS_COMPANION_TEXT.matcher(card.getCardText()).find();
    }

    boolean isTimeLordDoctorOnly(Card card) {
        if (card == null || card.getCardType() == null) {
            return false;
        }
        if (hasChangeling(card)) {
            return false;
        }
        String frontFace = frontFaceType(card);
        String[] parts = frontFace.split("\\s+[—–-]\\s+", 2);
        if (parts.length != 2) {
            return false;
        }
        String leftTypes = parts[0];
        String subtypes = parts[1].trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        return LEGENDARY_WORD.matcher(leftTypes).find()
            && CREATURE_WORD.matcher(leftTypes).find()
            && "time lord doctor".equals(subtypes);
    }

    private boolean hasChangeling(Card card) {
        if (hasKeywordToken(card, "changeling")) {
            return true;
        }
        return card.getCardText() != null && CHANGELING_WORD.matcher(card.getCardText()).find();
    }

    private boolean hasKeywordToken(Card card, String expectedKeyword) {
        String keywords = card.getCardKeywords();
        if (keywords == null || keywords.isBlank()) {
            return false;
        }
        return Arrays.stream(keywords.split(","))
            .map(String::trim)
            .anyMatch(kw -> expectedKeyword.equalsIgnoreCase(kw));
    }

    private String frontFaceType(Card card) {
        return card.getCardType().split("\\s*//\\s*", 2)[0];
    }
}
