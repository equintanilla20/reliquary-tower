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

class CommanderRuleSetTest {

    private final CommanderRuleSet commanderRuleSet = new CommanderRuleSet(
        new CommonDeckRules(new CardCopyLimitResolver()),
        new CommanderPairingValidator()
    );

    @Test
    void validSingleCommander100CardDeck_WithBasicsColorlessAndRelentlessRats_ShouldPass() {
        Deck deck = buildDeck();
        Card commander = cmdCard(1L, "Marrow-Gnawer", "Legendary Creature — Rat Rogue", "B", null, null, "legal");
        Card swamp = cmdCard(2L, "Swamp", "Basic Land — Swamp", "B", null, null, "legal");
        Card solRing = cmdCard(3L, "Sol Ring", "Artifact", null, null, "{T}: Add {C}{C}.", "legal");
        Card rats = cmdCard(
            4L,
            "Relentless Rats",
            "Creature — Rat",
            "B",
            null,
            "A deck can have any number of cards named Relentless Rats.",
            "legal"
        );
        Card maybeRed = cmdCard(99L, "Lightning Bolt", "Instant", "R", null, null, "legal");

        deck.getDeckCards().add(new DeckCard(deck, commander, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, swamp, 38, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, solRing, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, rats, 60, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, maybeRed, 1, DeckZone.MAYBEBOARD));

        List<DeckViolationResponse> violations = commanderRuleSet.validate(deck);

        assertTrue(violations.isEmpty(), () -> "Expected valid deck, got: " + violations);
    }

    @Test
    void validTwoPartnerCommanders_CombinedColorIdentity_ShouldPass() {
        Deck deck = buildDeck();
        Card thrasios = cmdCard(1L, "Thrasios, Triton Hero", "Legendary Creature — Merfolk Wizard", "G,U", "Partner", null, "legal");
        Card tymna = cmdCard(2L, "Tymna the Weaver", "Legendary Creature — Human Cleric", "W,B", "Lifelink,Partner", null, "legal");
        Card island = cmdCard(3L, "Island", "Basic Land — Island", "U", null, null, "legal");
        Card plains = cmdCard(4L, "Plains", "Basic Land — Plains", "W", null, null, "legal");
        Card swamp = cmdCard(5L, "Swamp", "Basic Land — Swamp", "B", null, null, "legal");
        Card forest = cmdCard(6L, "Forest", "Basic Land — Forest", "G", null, null, "legal");

        deck.getDeckCards().add(new DeckCard(deck, thrasios, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, tymna, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, island, 25, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, plains, 25, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, swamp, 24, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, forest, 24, DeckZone.MAINBOARD));

        List<DeckViolationResponse> violations = commanderRuleSet.validate(deck);

        assertTrue(violations.isEmpty(), () -> "Expected valid partner deck, got: " + violations);
    }

    @Test
    void twoCommandersWithoutPartner_AndPartnerWith_ShouldFailPairingCheck() {
        Deck deck = buildDeck();
        Card atraxa = cmdCard(1L, "Atraxa", "Legendary Creature — Phyrexian Angel", "W,U,B,G", "Flying", null, "legal");
        Card pir = cmdCard(2L, "Pir, Imaginative Rascal", "Legendary Creature — Human", "G", "Partner", "Partner with Toothy, Imaginary Friend", "legal");
        Card forest = cmdCard(3L, "Forest", "Basic Land — Forest", "G", null, null, "legal");

        deck.getDeckCards().add(new DeckCard(deck, atraxa, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, pir, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, forest, 98, DeckZone.MAINBOARD));

        List<ViolationCode> codes = commanderRuleSet.validate(deck).stream()
            .map(DeckViolationResponse::code)
            .toList();

        assertTrue(codes.contains(ViolationCode.INVALID_COMMANDER_PAIRING));
    }

    @Test
    void canBeYourCommanderText_AndMdfcFrontFace_ShouldBeEligibleCommanders() {
        Card teferi = cmdCard(1L, "Teferi, Temporal Archmage", "Legendary Planeswalker — Teferi", "U", null, "Teferi, Temporal Archmage can be your commander.", "legal");
        Card esika = cmdCard(2L, "Esika, God of the Tree // The Prismatic Bridge", "Legendary Creature — God // Legendary Enchantment", "W,U,B,R,G", null, null, "legal");
        Card nonLegend = cmdCard(3L, "Grizzly Bears", "Creature — Bear", "G", null, null, "legal");
        Card backFaceOnlyCreature = cmdCard(4L, "Front Artifact // Back Legendary Creature", "Artifact // Legendary Creature — Golem", "U", null, null, "legal");

        assertTrue(commanderRuleSet.isEligibleCommander(teferi));
        assertTrue(commanderRuleSet.isEligibleCommander(esika));
        assertFalse(commanderRuleSet.isEligibleCommander(nonLegend));
        assertFalse(commanderRuleSet.isEligibleCommander(backFaceOnlyCreature));
    }

    @Test
    void commanderViolations_SizeSingletonColorIdentitySideboardBannedAndInvalidCommander_ShouldAllReport() {
        Deck deck = buildDeck();
        Card nonLegend = cmdCard(1L, "Grizzly Bears", "Creature — Bear", "G", null, null, "legal");
        Card forest = cmdCard(2L, "Forest", "Basic Land — Forest", "G", null, null, "legal");
        Card solRingA = cmdCard(3L, "Sol Ring", "Artifact", null, null, null, "legal");
        Card solRingB = cmdCard(4L, "Sol Ring", "Artifact", null, null, null, "legal");
        Card bolt = cmdCard(5L, "Lightning Bolt", "Instant", "R", null, null, "legal");
        Card lotus = cmdCard(6L, "Black Lotus", "Artifact", null, null, null, "banned");

        deck.getDeckCards().add(new DeckCard(deck, nonLegend, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, forest, 97, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, solRingA, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, solRingB, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, bolt, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, lotus, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, forest, 1, DeckZone.SIDEBOARD));

        List<ViolationCode> codes = commanderRuleSet.validate(deck).stream()
            .map(DeckViolationResponse::code)
            .toList();

        assertTrue(codes.contains(ViolationCode.INVALID_COMMANDER_TYPE));
        assertTrue(codes.contains(ViolationCode.DECK_SIZE_TOO_LARGE)); // 1 + 101 = 102
        assertTrue(codes.contains(ViolationCode.ZONE_NOT_ALLOWED));
        assertTrue(codes.contains(ViolationCode.COPY_LIMIT_EXCEEDED)); // Sol Ring across 2 printings
        assertTrue(codes.contains(ViolationCode.COLOR_IDENTITY_VIOLATION)); // Red bolt in mono-green
        assertTrue(codes.contains(ViolationCode.CARD_BANNED)); // Black Lotus
    }

    @Test
    void missingCommanderAndTooSmallDeck_ShouldReportCommanderRequiredAndTooSmall() {
        Deck deck = buildDeck();
        Card forest = cmdCard(1L, "Forest", "Basic Land — Forest", "G", null, null, "legal");
        deck.getDeckCards().add(new DeckCard(deck, forest, 99, DeckZone.MAINBOARD));

        List<ViolationCode> codes = commanderRuleSet.validate(deck).stream()
            .map(DeckViolationResponse::code)
            .toList();

        assertTrue(codes.contains(ViolationCode.COMMANDER_REQUIRED));
        assertTrue(codes.contains(ViolationCode.DECK_SIZE_TOO_SMALL));
        assertFalse(codes.contains(ViolationCode.COLOR_IDENTITY_VIOLATION));
    }

    private Deck buildDeck() {
        Deck deck = new Deck();
        deck.setDeckId(1L);
        deck.setDeckName("Commander Test");
        deck.setFormat(DeckFormat.COMMANDER);
        deck.setDeckCards(new ArrayList<>());
        return deck;
    }

    private Card cmdCard(
        Long id,
        String name,
        String type,
        String colorIdentity,
        String keywords,
        String text,
        String commanderLegality
    ) {
        Card card = new Card();
        card.setCardId(id);
        card.setCardName(name);
        card.setCardType(type);
        card.setCardColorIdentity(colorIdentity);
        card.setCardKeywords(keywords);
        card.setCardText(text);
        card.setLegalities(Map.of("commander", commanderLegality));
        return card;
    }
}
