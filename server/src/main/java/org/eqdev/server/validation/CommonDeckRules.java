package org.eqdev.server.validation;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.OptionalInt;
import java.util.Set;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckZone;
import org.springframework.stereotype.Component;

@Component
public class CommonDeckRules {

    private final CardCopyLimitResolver copyLimitResolver;

    public CommonDeckRules(CardCopyLimitResolver copyLimitResolver) {
        this.copyLimitResolver = copyLimitResolver;
    }

    public List<DeckCard> extractPlayableEntries(Deck deck) {
        if (deck.getDeckCards() == null) {
            return List.of();
        }
        return deck.getDeckCards().stream()
            .filter(dc -> dc.getZone() != DeckZone.MAYBEBOARD)
            .toList();
    }

    public int countByZone(Deck deck, DeckZone zone) {
        if (deck.getDeckCards() == null) {
            return 0;
        }
        return deck.getDeckCards().stream()
            .filter(dc -> dc.getZone() == zone)
            .mapToInt(dc -> dc.getQuantity() != null ? dc.getQuantity() : 0)
            .sum();
    }

    public List<DeckViolationResponse> checkCopyLimits(List<DeckCard> playableEntries, int defaultMaxCopies) {
        Map<String, List<DeckCard>> byCardName = new LinkedHashMap<>();
        for (DeckCard entry : playableEntries) {
            Card card = entry.getCard();
            if (card == null || card.getCardName() == null) {
                continue;
            }
            String key = card.getCardName().toLowerCase(Locale.ROOT);
            byCardName.computeIfAbsent(key, ignored -> new ArrayList<>()).add(entry);
        }

        List<DeckViolationResponse> violations = new ArrayList<>();
        for (List<DeckCard> group : byCardName.values()) {
            Card representative = group.get(0).getCard();
            OptionalInt maxAllowed = copyLimitResolver.resolveMaxCopies(representative, defaultMaxCopies);
            if (maxAllowed.isEmpty()) {
                continue;
            }
            int totalCopies = group.stream()
                .mapToInt(dc -> dc.getQuantity() != null ? dc.getQuantity() : 0)
                .sum();
            if (totalCopies > maxAllowed.getAsInt()) {
                Set<DeckZone> zones = group.stream().map(DeckCard::getZone).collect(Collectors.toSet());
                DeckZone singleZone = zones.size() == 1 ? zones.iterator().next() : null;
                violations.add(DeckViolationResponse.cardLevel(
                    ViolationCode.COPY_LIMIT_EXCEEDED,
                    String.format(
                        "'%s' has %d copies, exceeding the limit of %d",
                        representative.getCardName(),
                        totalCopies,
                        maxAllowed.getAsInt()
                    ),
                    representative.getCardId(),
                    representative.getCardName(),
                    singleZone
                ));
            }
        }
        return violations;
    }

    public List<DeckViolationResponse> checkFormatLegality(List<DeckCard> playableEntries, String scryfallFormatKey) {
        List<DeckViolationResponse> violations = new ArrayList<>();
        for (DeckCard entry : playableEntries) {
            Card card = entry.getCard();
            if (card == null) {
                continue;
            }
            String status = card.getLegalityStatus(scryfallFormatKey).orElse("not_legal");
            if (!"legal".equalsIgnoreCase(status)) {
                boolean banned = "banned".equalsIgnoreCase(status);
                ViolationCode code = banned ? ViolationCode.CARD_BANNED : ViolationCode.CARD_NOT_LEGAL;
                String message = banned
                    ? String.format("'%s' is banned in %s", card.getCardName(), scryfallFormatKey)
                    : String.format("'%s' is not legal in %s (status: %s)", card.getCardName(), scryfallFormatKey, status);
                violations.add(DeckViolationResponse.cardLevel(
                    code,
                    message,
                    card.getCardId(),
                    card.getCardName(),
                    entry.getZone()
                ));
            }
        }
        return violations;
    }
}
