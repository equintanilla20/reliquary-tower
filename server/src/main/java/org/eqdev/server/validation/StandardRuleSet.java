package org.eqdev.server.validation;

import java.util.ArrayList;
import java.util.List;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.springframework.stereotype.Component;

@Component
public class StandardRuleSet implements DeckFormatRuleSet {

    static final int MIN_MAINBOARD_SIZE = 60;
    static final int MAX_SIDEBOARD_SIZE = 15;
    static final int DEFAULT_MAX_COPIES = 4;

    private final CommonDeckRules commonRules;

    public StandardRuleSet(CommonDeckRules commonRules) {
        this.commonRules = commonRules;
    }

    @Override
    public DeckFormat getFormat() {
        return DeckFormat.STANDARD;
    }

    @Override
    public List<DeckViolationResponse> validate(Deck deck) {
        List<DeckViolationResponse> violations = new ArrayList<>();

        int mainboardCount = commonRules.countByZone(deck, DeckZone.MAINBOARD);
        int sideboardCount = commonRules.countByZone(deck, DeckZone.SIDEBOARD);
        int commanderCount = commonRules.countByZone(deck, DeckZone.COMMANDER);

        if (mainboardCount < MIN_MAINBOARD_SIZE) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.DECK_SIZE_TOO_SMALL,
                String.format(
                    "Standard mainboard must have at least %d cards (currently %d)",
                    MIN_MAINBOARD_SIZE,
                    mainboardCount
                ),
                DeckZone.MAINBOARD
            ));
        }

        if (sideboardCount > MAX_SIDEBOARD_SIZE) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.SIDEBOARD_TOO_LARGE,
                String.format(
                    "Standard sideboard may have at most %d cards (currently %d)",
                    MAX_SIDEBOARD_SIZE,
                    sideboardCount
                ),
                DeckZone.SIDEBOARD
            ));
        }

        if (commanderCount > 0) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.ZONE_NOT_ALLOWED,
                "Standard decks cannot have cards in the COMMANDER zone",
                DeckZone.COMMANDER
            ));
        }

        List<DeckCard> playableEntries = commonRules.extractPlayableEntries(deck);
        violations.addAll(commonRules.checkCopyLimits(playableEntries, DEFAULT_MAX_COPIES));
        DeckFormat.STANDARD.getScryfallLegalityKey()
            .ifPresent(key -> violations.addAll(commonRules.checkFormatLegality(playableEntries, key)));

        return violations;
    }
}
