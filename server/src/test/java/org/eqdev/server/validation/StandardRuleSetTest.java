package org.eqdev.server.validation;

import static org.junit.jupiter.api.Assertions.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.junit.jupiter.api.Test;

class StandardRuleSetTest {

    private final StandardRuleSet standardRuleSet = new StandardRuleSet(new CommonDeckRules(new CardCopyLimitResolver()));

    @Test
    void validStandardDeck_60Main15SideWithHareApparentAndBasics_ShouldHaveNoViolations() {
        Deck deck = buildDeck();
        Card plains = standardCard(1L, "Plains", "Basic Land — Plains", null, "legal");
        Card hare = standardCard(
            2L,
            "Hare Apparent",
            "Creature — Rabbit Noble",
            "A deck can have any number of cards named Hare Apparent.",
            "legal"
        );
        Card shock = standardCard(3L, "Shock", "Instant", "Shock deals 2 damage to any target.", "legal");
        Card negate = standardCard(4L, "Negate", "Instant", "Counter target noncreature spell.", "legal");
        Card duresses = standardCard(5L, "Duress", "Sorcery", "Target opponent reveals their hand.", "legal");
        Card maybeBanned = standardCard(99L, "Black Lotus", "Artifact", null, "not_legal");

        deck.getDeckCards().add(new DeckCard(deck, plains, 24, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, hare, 32, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, shock, 4, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, negate, 4, DeckZone.SIDEBOARD));
        deck.getDeckCards().add(new DeckCard(deck, duresses, 4, DeckZone.SIDEBOARD));
        deck.getDeckCards().add(new DeckCard(deck, plains, 7, DeckZone.SIDEBOARD));
        // MAYBEBOARD must be ignored
        deck.getDeckCards().add(new DeckCard(deck, maybeBanned, 10, DeckZone.MAYBEBOARD));

        List<DeckViolationResponse> violations = standardRuleSet.validate(deck);

        assertTrue(violations.isEmpty(), () -> "Expected no violations, got: " + violations);
    }

    @Test
    void standardDeck_TooSmallMainboardAndOversizedSideboardAndCommanderZone_ShouldReportAllDeckViolations() {
        Deck deck = buildDeck();
        Card plains = standardCard(1L, "Plains", "Basic Land — Plains", null, "legal");
        Card commander = standardCard(2L, "Atraxa", "Legendary Creature — Phyrexian Angel", null, "legal");

        deck.getDeckCards().add(new DeckCard(deck, plains, 40, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, plains, 16, DeckZone.SIDEBOARD));
        deck.getDeckCards().add(new DeckCard(deck, commander, 1, DeckZone.COMMANDER));

        List<ViolationCode> codes = standardRuleSet.validate(deck).stream()
            .map(DeckViolationResponse::code)
            .toList();

        assertTrue(codes.contains(ViolationCode.DECK_SIZE_TOO_SMALL));
        assertTrue(codes.contains(ViolationCode.SIDEBOARD_TOO_LARGE));
        assertTrue(codes.contains(ViolationCode.ZONE_NOT_ALLOWED));
    }

    @Test
    void standardDeck_Exceeds4CopiesAcrossPrintingsAndZones_ShouldReportCopyLimitExceeded() {
        Deck deck = buildDeck();
        Card plains = standardCard(1L, "Plains", "Basic Land — Plains", null, "legal");
        Card boltPrintA = standardCard(10L, "Shock", "Instant", null, "legal");
        Card boltPrintB = standardCard(11L, "Shock", "Instant", null, "legal");

        deck.getDeckCards().add(new DeckCard(deck, plains, 56, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, boltPrintA, 3, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, boltPrintB, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, boltPrintB, 1, DeckZone.SIDEBOARD));

        List<DeckViolationResponse> violations = standardRuleSet.validate(deck);

        assertEquals(1, violations.size());
        assertEquals(ViolationCode.COPY_LIMIT_EXCEEDED, violations.get(0).code());
        assertEquals("Shock", violations.get(0).cardName());
        assertNull(violations.get(0).zone(), "Spanning multiple zones should report null zone");
    }

    @Test
    void standardDeck_BannedAndNotLegalCards_ShouldDistinguishViolationCodes() {
        Deck deck = buildDeck();
        Card plains = standardCard(1L, "Plains", "Basic Land — Plains", null, "legal");
        Card bannedCard = standardCard(2L, "Fable of the Mirror-Breaker", "Enchantment — Saga", null, "banned");
        Card notLegalCard = standardCard(3L, "Sol Ring", "Artifact", null, "not_legal");

        deck.getDeckCards().add(new DeckCard(deck, plains, 58, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, bannedCard, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, notLegalCard, 1, DeckZone.MAINBOARD));

        List<DeckViolationResponse> violations = standardRuleSet.validate(deck);

        assertEquals(2, violations.size());
        assertTrue(violations.stream().anyMatch(v ->
            v.code() == ViolationCode.CARD_BANNED && "Fable of the Mirror-Breaker".equals(v.cardName())
        ));
        assertTrue(violations.stream().anyMatch(v ->
            v.code() == ViolationCode.CARD_NOT_LEGAL && "Sol Ring".equals(v.cardName())
        ));
    }

    private Deck buildDeck() {
        Deck deck = new Deck();
        deck.setDeckId(1L);
        deck.setDeckName("Standard Test");
        deck.setFormat(DeckFormat.STANDARD);
        deck.setDeckCards(new ArrayList<>());
        return deck;
    }

    private Card standardCard(Long id, String name, String type, String text, String standardLegality) {
        Card card = new Card();
        card.setCardId(id);
        card.setCardName(name);
        card.setCardType(type);
        card.setCardText(text);
        card.setLegalities(Map.of("standard", standardLegality));
        return card;
    }
}
