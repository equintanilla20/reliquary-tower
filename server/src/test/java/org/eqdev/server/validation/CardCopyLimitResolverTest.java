package org.eqdev.server.validation;

import static org.junit.jupiter.api.Assertions.*;

import java.util.OptionalInt;

import org.eqdev.server.model.Card;
import org.junit.jupiter.api.Test;

class CardCopyLimitResolverTest {

    private final CardCopyLimitResolver resolver = new CardCopyLimitResolver();

    @Test
    void basicLands_IncludingSnowBasics_ShouldBeUnlimited() {
        Card plains = card("Plains", "Basic Land — Plains", null);
        Card snowIsland = card("Snow-Covered Island", "Basic Snow Land — Island", null);

        assertEquals(OptionalInt.empty(), resolver.resolveMaxCopies(plains, 4));
        assertEquals(OptionalInt.empty(), resolver.resolveMaxCopies(snowIsland, 1));
    }

    @Test
    void nonBasicLand_ShouldUseDefaultCopyLimit() {
        Card commandTower = card("Command Tower", "Land", "{T}: Add one mana of any color in your commander's color identity.");

        assertEquals(OptionalInt.of(1), resolver.resolveMaxCopies(commandTower, 1));
        assertEquals(OptionalInt.of(4), resolver.resolveMaxCopies(commandTower, 4));
    }

    @Test
    void relentlessOracleText_ShouldBeUnlimited() {
        Card hareApparent = card(
            "Hare Apparent",
            "Creature — Rabbit Noble",
            "When this creature enters, create a number of 1/1 white Rabbit creature tokens equal to the number of other creatures you control named Hare Apparent.\nA deck can have any number of cards named Hare Apparent."
        );
        Card relentlessRats = card(
            "Relentless Rats",
            "Creature — Rat",
            "Relentless Rats gets +1/+1 for each other creature on the battlefield named Relentless Rats.\nA deck can have any number of cards named Relentless Rats."
        );

        assertEquals(OptionalInt.empty(), resolver.resolveMaxCopies(hareApparent, 4));
        assertEquals(OptionalInt.empty(), resolver.resolveMaxCopies(relentlessRats, 1));
    }

    @Test
    void customCapOracleText_WordAndDigitNumbers_ShouldReturnExactLimit() {
        Card sevenDwarves = card(
            "Seven Dwarves",
            "Creature — Dwarf",
            "Seven Dwarves gets +1/+1 for each other creature you control named Seven Dwarves.\nA deck can have up to seven cards named Seven Dwarves."
        );
        Card nazgul = card(
            "Nazgûl",
            "Creature — Wraith Knight",
            "Deathtouch\nA deck can have up to nine cards named Nazgûl."
        );
        Card numericCard = card(
            "Future Twelve",
            "Creature — Construct",
            "A deck can have up to 12 cards named Future Twelve."
        );

        assertEquals(OptionalInt.of(7), resolver.resolveMaxCopies(sevenDwarves, 1));
        assertEquals(OptionalInt.of(9), resolver.resolveMaxCopies(nazgul, 4));
        assertEquals(OptionalInt.of(12), resolver.resolveMaxCopies(numericCard, 4));
    }

    @Test
    void standardCard_ShouldUseFormatDefault() {
        Card bolt = card("Lightning Bolt", "Instant", "Lightning Bolt deals 3 damage to any target.");

        assertEquals(OptionalInt.of(4), resolver.resolveMaxCopies(bolt, 4));
        assertEquals(OptionalInt.of(1), resolver.resolveMaxCopies(bolt, 1));
    }

    private Card card(String name, String type, String text) {
        Card c = new Card();
        c.setCardName(name);
        c.setCardType(type);
        c.setCardText(text);
        return c;
    }
}
