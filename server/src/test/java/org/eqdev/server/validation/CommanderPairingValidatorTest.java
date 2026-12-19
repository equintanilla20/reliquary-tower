package org.eqdev.server.validation;

import static org.junit.jupiter.api.Assertions.*;

import org.eqdev.server.model.Card;
import org.junit.jupiter.api.Test;

class CommanderPairingValidatorTest {

    private final CommanderPairingValidator validator = new CommanderPairingValidator();

    @Test
    void partnerWith_ExactMutualPair_ShouldBeValidAndRejectMismatches() {
        Card pir = card("Pir, Imaginative Rascal", "Legendary Creature — Human", "Partner",
            "Partner with Toothy, Imaginary Friend (When this creature enters, target player may put Toothy into their hand from their library, then shuffle.)");
        Card toothy = card("Toothy, Imaginary Friend", "Legendary Creature — Illusion", "Partner",
            "Partner with Pir, Imaginative Rascal (When this creature enters, target player may put Pir into their hand from their library, then shuffle.)");
        Card thrasios = card("Thrasios, Triton Hero", "Legendary Creature — Merfolk Wizard", "Partner", "Partner");
        Card will = card("Will Kenrith", "Legendary Planeswalker — Will", "Partner",
            "Partner with Rowan Kenrith\nWill Kenrith can be your commander.");
        Card rowan = card("Rowan Kenrith", "Legendary Planeswalker — Rowan", "Partner",
            "Partner with Will Kenrith\nRowan Kenrith can be your commander.");

        assertTrue(validator.validatePairing(pir, toothy).isEmpty());
        assertTrue(validator.validatePairing(toothy, pir).isEmpty());
        assertTrue(validator.validatePairing(will, rowan).isEmpty());

        assertTrue(validator.validatePairing(pir, thrasios).isPresent());
        assertTrue(validator.validatePairing(pir, rowan).isPresent());
    }

    @Test
    void friendsForever_ShouldPairOnlyWithFriendsForever() {
        Card lucas = card("Bjorna, Nightfall Alchemist", "Legendary Creature — Human", "Friends forever",
            "Friends forever (You can have two commanders if both have friends forever.)");
        Card dustin = card("Hargilde, Kindly Runechanter", "Legendary Creature — Human", "Friends forever",
            "Friends forever");
        Card tymna = card("Tymna the Weaver", "Legendary Creature — Human Cleric", "Partner", "Partner");

        assertTrue(validator.validatePairing(lucas, dustin).isEmpty());
        assertTrue(validator.validatePairing(lucas, tymna).isPresent());
    }

    @Test
    void chooseABackground_ShouldPairOnlyWithLegendaryBackgroundInEitherOrder() {
        Card wilson = card("Wilson, Refined Grizzly", "Legendary Creature — Bear Warrior", "Choose a Background",
            "Vigilance\nChoose a Background (You can have a Background as a second commander.)");
        Card cultist = card("Cultist of the Absolute", "Legendary Enchantment — Background", null,
            "Commander creatures you own get +3/+3.");
        Card nonBackgroundEnchantment = card("Rhystic Study", "Legendary Enchantment", null, null);
        Card regularLegend = card("Giada, Font of Hope", "Legendary Creature — Angel", "Flying", null);

        assertTrue(validator.validatePairing(wilson, cultist).isEmpty());
        assertTrue(validator.validatePairing(cultist, wilson).isEmpty());
        assertTrue(validator.validatePairing(wilson, nonBackgroundEnchantment).isPresent());
        assertTrue(validator.validatePairing(regularLegend, cultist).isPresent());
        assertTrue(validator.validatePairing(cultist, cultist).isPresent());
    }

    @Test
    void doctorsCompanion_ShouldPairOnlyWithExclusiveTimeLordDoctor() {
        Card rose = card("Rose Tyler", "Legendary Creature — Human", "Doctor's companion",
            "Doctor's companion (You can have two commanders if the other is the Doctor.)");
        Card tenthDoctor = card("The Tenth Doctor", "Legendary Creature — Time Lord Doctor", null, null);
        Card master = card("The Master, Formed Anew", "Legendary Creature — Time Lord", null, null);
        Card doctorWizard = card("Hybrid Doctor", "Legendary Creature — Time Lord Doctor Wizard", null, null);
        Card changelingDoctor = card("Chameleon Doctor", "Legendary Creature — Time Lord Doctor", "Changeling", "Changeling");
        Card amy = card("Amy Pond", "Legendary Creature — Human", "Doctor's companion", "Doctor's companion");

        assertTrue(validator.validatePairing(rose, tenthDoctor).isEmpty());
        assertTrue(validator.validatePairing(tenthDoctor, rose).isEmpty());
        assertTrue(validator.validatePairing(rose, master).isPresent());
        assertTrue(validator.validatePairing(rose, doctorWizard).isPresent());
        assertTrue(validator.validatePairing(rose, changelingDoctor).isPresent());
        assertTrue(validator.validatePairing(rose, amy).isPresent());
    }

    private Card card(String name, String type, String keywords, String text) {
        Card c = new Card();
        c.setCardName(name);
        c.setCardType(type);
        c.setCardKeywords(keywords);
        c.setCardText(text);
        return c;
    }
}
