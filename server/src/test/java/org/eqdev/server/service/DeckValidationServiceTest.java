package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.eqdev.server.dto.response.DeckValidationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.validation.CardCopyLimitResolver;
import org.eqdev.server.validation.CasualRuleSet;
import org.eqdev.server.validation.CommanderPairingValidator;
import org.eqdev.server.validation.CommanderRuleSet;
import org.eqdev.server.validation.CommonDeckRules;
import org.eqdev.server.validation.DeckFormatRuleRegistry;
import org.eqdev.server.validation.StandardRuleSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DeckValidationServiceTest {

    @Mock
    private DeckRepository deckRepository;

    private DeckValidationService deckValidationService;

    @BeforeEach
    void setUp() {
        CommonDeckRules commonRules = new CommonDeckRules(new CardCopyLimitResolver());
        DeckFormatRuleRegistry registry = new DeckFormatRuleRegistry(List.of(
            new CasualRuleSet(),
            new StandardRuleSet(commonRules),
            new CommanderRuleSet(commonRules, new CommanderPairingValidator())
        ));
        deckValidationService = new DeckValidationService(deckRepository, registry, commonRules);
    }

    @Test
    void validateDeck_CasualFormat_ShouldAlwaysBeValidAndReportZoneCounts() {
        Deck deck = new Deck();
        deck.setDeckId(1L);
        deck.setDeckName("Kitchen Table");
        deck.setFormat(DeckFormat.CASUAL);
        deck.setDeckCards(new ArrayList<>());

        Card lotus = new Card();
        lotus.setCardId(10L);
        lotus.setCardName("Black Lotus");
        lotus.setLegalities(Map.of("standard", "not_legal", "commander", "banned"));

        deck.getDeckCards().add(new DeckCard(deck, lotus, 10, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, lotus, 2, DeckZone.MAYBEBOARD));

        when(deckRepository.findWithCardsByDeckId(1L)).thenReturn(Optional.of(deck));

        DeckValidationResponse response = deckValidationService.validateDeck(1L);

        assertTrue(response.valid());
        assertEquals(DeckFormat.CASUAL, response.format());
        assertEquals(10, response.mainboardCount());
        assertEquals(0, response.sideboardCount());
        assertEquals(0, response.commanderCount());
        assertEquals(2, response.maybeboardCount());
        assertTrue(response.violations().isEmpty());
    }

    @Test
    void validateDeck_MissingDeck_ShouldThrowDeckNotFoundException() {
        when(deckRepository.findWithCardsByDeckId(999L)).thenReturn(Optional.empty());

        assertThrows(DeckNotFoundException.class, () -> deckValidationService.validateDeck(999L));
    }

    @Test
    void ruleRegistry_MissingFormatImplementation_ShouldFailFast() {
        assertThrows(IllegalStateException.class, () -> new DeckFormatRuleRegistry(List.of(new CasualRuleSet())));
    }

    @Test
    void validateDeck_StandardDeckWithViolations_ShouldReturnInvalidResult() {
        Deck deck = new Deck();
        deck.setDeckId(2L);
        deck.setDeckName("Short Standard");
        deck.setFormat(DeckFormat.STANDARD);
        deck.setDeckCards(new ArrayList<>());

        when(deckRepository.findWithCardsByDeckId(2L)).thenReturn(Optional.of(deck));

        DeckValidationResponse response = deckValidationService.validateDeck(2L);

        assertFalse(response.valid());
        assertEquals(DeckFormat.STANDARD, response.format());
        assertEquals(1, response.violations().size());
        assertEquals(ViolationCode.DECK_SIZE_TOO_SMALL, response.violations().get(0).code());
    }

    @Test
    void validateDeck_PrivateDeckViewedByNonOwner_ShouldThrowDeckNotFoundException() {
        org.eqdev.server.model.AppUser owner = new org.eqdev.server.model.AppUser();
        owner.setId(1L);

        Deck deck = new Deck();
        deck.setDeckId(3L);
        deck.setDeckName("Secret Brew");
        deck.setFormat(DeckFormat.CASUAL);
        deck.setVisibility(org.eqdev.server.model.DeckVisibility.PRIVATE);
        deck.setUser(owner);
        deck.setDeckCards(new ArrayList<>());

        when(deckRepository.findWithCardsByDeckId(3L)).thenReturn(Optional.of(deck));

        assertThrows(DeckNotFoundException.class, () -> deckValidationService.validateDeck(3L, 2L, false));
        assertTrue(deckValidationService.validateDeck(3L, 1L, false).valid());
    }
}
