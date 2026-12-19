package org.eqdev.server.service;

import java.util.List;

import org.eqdev.server.dto.response.DeckValidationResponse;
import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.security.DeckAccessPolicy;
import org.eqdev.server.validation.CommonDeckRules;
import org.eqdev.server.validation.DeckFormatRuleRegistry;
import org.eqdev.server.validation.DeckFormatRuleSet;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class DeckValidationService {

    private final DeckRepository deckRepository;
    private final DeckFormatRuleRegistry ruleRegistry;
    private final CommonDeckRules commonRules;

    public DeckValidationService(
        DeckRepository deckRepository,
        DeckFormatRuleRegistry ruleRegistry,
        CommonDeckRules commonRules
    ) {
        this.deckRepository = deckRepository;
        this.ruleRegistry = ruleRegistry;
        this.commonRules = commonRules;
    }

    public DeckValidationResponse validateDeck(Long deckId) {
        return validateDeck(deckId, null, false);
    }

    public DeckValidationResponse validateDeck(Long deckId, Long viewerUserId, boolean isAdmin) {
        Deck deck = deckRepository.findWithCardsByDeckId(deckId)
            .orElseThrow(() -> new DeckNotFoundException("Deck with ID " + deckId + " not found"));
        DeckAccessPolicy.requireReadable(deck, viewerUserId, isAdmin);

        DeckFormat format = deck.getFormat() != null ? deck.getFormat() : DeckFormat.CASUAL;
        DeckFormatRuleSet ruleSet = ruleRegistry.getRuleSet(format);
        List<DeckViolationResponse> violations = ruleSet.validate(deck);

        int mainboardCount = commonRules.countByZone(deck, DeckZone.MAINBOARD);
        int sideboardCount = commonRules.countByZone(deck, DeckZone.SIDEBOARD);
        int commanderCount = commonRules.countByZone(deck, DeckZone.COMMANDER);
        int maybeboardCount = commonRules.countByZone(deck, DeckZone.MAYBEBOARD);

        return new DeckValidationResponse(
            violations.isEmpty(),
            format,
            mainboardCount,
            sideboardCount,
            commanderCount,
            maybeboardCount,
            violations
        );
    }
}
