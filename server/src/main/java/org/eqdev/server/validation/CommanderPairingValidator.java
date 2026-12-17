package org.eqdev.server.validation;

import java.util.Arrays;
import java.util.Optional;
import java.util.regex.Pattern;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.DeckZone;
import org.springframework.stereotype.Component;

/**
 * Validates two-commander pairings.
 * Currently supports generic {@code Partner}; full pairing mechanics
 * (Partner with, Choose a Background, Friends forever, Doctor's companion) are tracked in #56.
 */
@Component
public class CommanderPairingValidator {

    private static final Pattern PARTNER_WITH_PATTERN = Pattern.compile("\\bpartner\\s+with\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern STANDALONE_PARTNER_LINE = Pattern.compile(
        "(?im)^partner(\\s*\\([^)]*\\))?\\s*$"
    );

    public Optional<DeckViolationResponse> validatePairing(Card first, Card second) {
        if (hasGenericPartner(first) && hasGenericPartner(second)) {
            return Optional.empty();
        }
        return Optional.of(DeckViolationResponse.deckLevel(
            ViolationCode.INVALID_COMMANDER_PAIRING,
            String.format(
                "Commanders '%s' and '%s' cannot be paired; both must have Partner",
                first != null ? first.getCardName() : "unknown",
                second != null ? second.getCardName() : "unknown"
            ),
            DeckZone.COMMANDER
        ));
    }

    boolean hasGenericPartner(Card card) {
        if (card == null) {
            return false;
        }
        String text = card.getCardText();
        if (text != null && PARTNER_WITH_PATTERN.matcher(text).find()) {
            return false;
        }
        String keywords = card.getCardKeywords();
        if (keywords != null && !keywords.isBlank()) {
            boolean hasPartnerKeyword = Arrays.stream(keywords.split(","))
                .map(String::trim)
                .anyMatch(kw -> "partner".equalsIgnoreCase(kw));
            if (hasPartnerKeyword) {
                return true;
            }
        }
        return text != null && STANDALONE_PARTNER_LINE.matcher(text).find();
    }
}
