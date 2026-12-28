package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;

import org.eqdev.server.model.DeckZone;
import org.junit.jupiter.api.Test;

class DeckListParserTest {

    private final DeckListParser parser = new DeckListParser();

    @Test
    void parse_ArenaAndMoxfieldFormatsWithSections_ShouldExtractZonesQuantitiesNamesAndSets() {
        String text = """
            // Sample Commander list
            Commander
            1 Esika, God of the Tree // The Prismatic Bridge (KHM) 168 *F*

            Deck
            1x Sol Ring (CMD) 235
            4 Lightning Bolt (FDN)
            20 Plains

            Sideboard (2)
            2 Negate
            SB: 1 Dispel

            Maybeboard:
            # Draft ideas
            1 Rhystic Study (WOT) 25
            """;

        DeckListParser.ParseResult result = parser.parse(text);

        assertTrue(result.invalidLines().isEmpty());
        assertEquals(7, result.parsedLines().size());

        DeckListParser.ParsedLine commander = result.parsedLines().get(0);
        assertEquals(DeckZone.COMMANDER, commander.zone());
        assertEquals(1, commander.quantity());
        assertEquals("Esika, God of the Tree // The Prismatic Bridge", commander.cardName());
        assertEquals("khm", commander.setCode());

        DeckListParser.ParsedLine solRing = result.parsedLines().get(1);
        assertEquals(DeckZone.MAINBOARD, solRing.zone());
        assertEquals(1, solRing.quantity());
        assertEquals("Sol Ring", solRing.cardName());
        assertEquals("cmd", solRing.setCode());

        DeckListParser.ParsedLine bolt = result.parsedLines().get(2);
        assertEquals(4, bolt.quantity());
        assertEquals("Lightning Bolt", bolt.cardName());
        assertEquals("fdn", bolt.setCode());

        DeckListParser.ParsedLine plains = result.parsedLines().get(3);
        assertEquals(20, plains.quantity());
        assertEquals("Plains", plains.cardName());
        assertNull(plains.setCode());

        DeckListParser.ParsedLine sbNegate = result.parsedLines().get(4);
        assertEquals(DeckZone.SIDEBOARD, sbNegate.zone());

        DeckListParser.ParsedLine sbDispel = result.parsedLines().get(5);
        assertEquals(DeckZone.SIDEBOARD, sbDispel.zone());
        assertEquals("Dispel", sbDispel.cardName());

        DeckListParser.ParsedLine maybeStudy = result.parsedLines().get(6);
        assertEquals(DeckZone.MAYBEBOARD, maybeStudy.zone());
        assertEquals("Rhystic Study", maybeStudy.cardName());
        assertEquals("wot", maybeStudy.setCode());
    }

    @Test
    void parse_InvalidLines_ShouldCollectWithoutAbortingValidLines() {
        String text = """
            4 Lightning Bolt
            Not A Valid Line
            0 Sol Ring
            1000 Plains
            2 Counterspell
            """;

        DeckListParser.ParseResult result = parser.parse(text);

        assertEquals(2, result.parsedLines().size());
        assertEquals(3, result.invalidLines().size());
        assertTrue(result.invalidLines().contains("Not A Valid Line"));
        assertTrue(result.invalidLines().contains("0 Sol Ring"));
        assertTrue(result.invalidLines().contains("1000 Plains"));
    }

    @Test
    void parse_SecretLairArchidektAndSpecialCollectorLines_ShouldExtractSetCollectorAndCleanName() {
        String text = """
            1 Mister Sinister, Hubris Unbound (SLD) 1744 *F*
            1 Osgiliath, Fallen Capital (LTC) 369 [Land] ^Have,#37d67a^
            1 Sol Ring (SLD) 1512† *E* #Ramp
            1 Command Tower (SLD) 1423★ (F)
            1 Delver of Secrets / Insectile Aberration (ISD) 51
            """;

        DeckListParser.ParseResult result = parser.parse(text);

        assertTrue(result.invalidLines().isEmpty());
        assertEquals(5, result.parsedLines().size());

        DeckListParser.ParsedLine sinister = result.parsedLines().get(0);
        assertEquals("Mister Sinister, Hubris Unbound", sinister.cardName());
        assertEquals("sld", sinister.setCode());
        assertEquals("1744", sinister.collectorNumber());

        DeckListParser.ParsedLine osgiliath = result.parsedLines().get(1);
        assertEquals("Osgiliath, Fallen Capital", osgiliath.cardName());
        assertEquals("ltc", osgiliath.setCode());
        assertEquals("369", osgiliath.collectorNumber());

        DeckListParser.ParsedLine solRing = result.parsedLines().get(2);
        assertEquals("Sol Ring", solRing.cardName());
        assertEquals("sld", solRing.setCode());
        assertEquals("1512†", solRing.collectorNumber());

        DeckListParser.ParsedLine tower = result.parsedLines().get(3);
        assertEquals("Command Tower", tower.cardName());
        assertEquals("sld", tower.setCode());
        assertEquals("1423★", tower.collectorNumber());

        DeckListParser.ParsedLine delver = result.parsedLines().get(4);
        assertEquals("Delver of Secrets // Insectile Aberration", delver.cardName());
        assertEquals("isd", delver.setCode());
        assertEquals("51", delver.collectorNumber());
    }
}
