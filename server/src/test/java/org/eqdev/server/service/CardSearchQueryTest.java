package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.UUID;

import org.eqdev.server.dto.CardFilter;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.model.Card;
import org.eqdev.server.repository.CardRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class CardSearchQueryTest {

    @Autowired
    private CardRepository cardRepository;

    @Autowired
    private CardService cardService;

    @BeforeEach
    void setUp() {
        cardRepository.deleteAll();

        cardRepository.saveAll(List.of(
            card("Black Lotus", "rare", "Artifact", 0.0, null, null, "lea", "Limited Edition Alpha"),
            card("Dragonback Lancer", "common", "Creature — Human Soldier", 4.0, "W", "W", "tdm", "Tarkir: Dragonstorm"),
            card("Sol Ring", "uncommon", "Artifact", 1.0, null, null, "lea", "Limited Edition Alpha"),
            card("Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander"),
            card("Sol Ring", "uncommon", "Artifact", 1.0, null, null, "c21", "Commander 2021"),
            card("Zetalpa, Primal Dawn", "rare", "Legendary Creature — Elder Dinosaur", 8.0, "W", "W", "rix", "Rivals of Ixalan")
        ));
    }

    @Test
    void searchCardsAdvanced_ShouldDeduplicateReprintsBeforePagination() {
        CardFilter emptyFilter = new CardFilter(null, null, null, null, null, null, null, null, null);

        List<CardResponse> page0 = cardService.searchCardsAdvanced(emptyFilter, 0, 2);
        List<CardResponse> page1 = cardService.searchCardsAdvanced(emptyFilter, 1, 2);

        assertEquals(List.of("Black Lotus", "Dragonback Lancer"),
            page0.stream().map(CardResponse::cardName).toList());
        assertEquals(List.of("Sol Ring", "Zetalpa, Primal Dawn"),
            page1.stream().map(CardResponse::cardName).toList());
    }

    @Test
    void searchCardsAdvanced_WithSetFilter_ShouldReturnMatchingPrinting() {
        CardFilter cmdFilter = new CardFilter("sol", null, null, null, null, "cmd", null, null, null);

        List<CardResponse> results = cardService.searchCardsAdvanced(cmdFilter, 0, 10);

        assertEquals(1, results.size());
        assertEquals("Sol Ring", results.get(0).cardName());
        assertEquals("cmd", results.get(0).cardSet());
    }

    @Test
    void searchCardsByType_ShouldMatchPartialCaseInsensitiveTypeLine() {
        List<CardResponse> creatures = cardService.searchCardsByType("creature");

        assertEquals(List.of("Dragonback Lancer", "Zetalpa, Primal Dawn"),
            creatures.stream().map(CardResponse::cardName).toList());
    }

    @Test
    void searchCardsByColorIdentityAndSetName_ShouldQueryDatabaseDirectly() {
        List<CardResponse> whiteCards = cardService.searchCardsByColorIdentity("w");
        assertEquals(2, whiteCards.size());

        List<CardResponse> tdmCards = cardService.searchCardsBySetName("tarkir: dragonstorm");
        assertEquals(1, tdmCards.size());
        assertEquals("Dragonback Lancer", tdmCards.get(0).cardName());
    }

    @Test
    void searchCards_ByFlavorName_ShouldFindOsgiliathAndMisterSinisterReskins() {
        Card korHavenOriginal = card("Kor Haven", "rare", "Legendary Land", 0.0, null, null, "nem", "Nemesis");
        Card osgiliath = card("Kor Haven", "rare", "Legendary Land", 0.0, null, null, "ltc", "Tales of Middle-earth Commander");
        osgiliath.setFlavorName("Osgiliath, Fallen Capital");
        osgiliath.setCollectorNumber("369");

        Card endrekOriginal = card("Endrek Sahr, Master Breeder", "rare", "Legendary Creature — Human Wizard", 5.0, "B", "B", "tsp", "Time Spiral");
        Card misterSinister = card("Endrek Sahr, Master Breeder", "rare", "Legendary Creature — Human Wizard", 5.0, "B", "B", "sld", "Secret Lair Drop");
        misterSinister.setFlavorName("Mister Sinister, Hubris Unbound");
        misterSinister.setCollectorNumber("1744");

        cardRepository.saveAll(List.of(korHavenOriginal, osgiliath, endrekOriginal, misterSinister));

        // Searching "Osgiliath, Fallen Capital" via searchCards (omnibar query) returns the LTC printing
        CardFilter osgiliathFilter = new CardFilter("Osgiliath", null, null, null, null, null, null, null, null);
        List<CardResponse> osgiliathResults = cardService.searchCardsAdvanced(osgiliathFilter, 0, 10);
        assertEquals(1, osgiliathResults.size());
        assertEquals("Kor Haven", osgiliathResults.get(0).cardName());
        assertEquals("Osgiliath, Fallen Capital", osgiliathResults.get(0).flavorName());
        assertEquals("ltc", osgiliathResults.get(0).cardSet());
        assertEquals("369", osgiliathResults.get(0).collectorNumber());

        // Searching "Mister Sinister" via searchCardsByName also matches flavorName
        List<CardResponse> sinisterResults = cardService.searchCardsByName("Mister Sinister", 0, 10);
        assertEquals(1, sinisterResults.size());
        assertEquals("Endrek Sahr, Master Breeder", sinisterResults.get(0).cardName());
        assertEquals("Mister Sinister, Hubris Unbound", sinisterResults.get(0).flavorName());
        assertEquals("sld", sinisterResults.get(0).cardSet());
    }

    @Test
    void searchAvatarCards_ShouldReturnPlaneswalkerAndLegendaryCreaturePrintingsWithArtOnly() {
        Card jaceWwk = card("Jace, the Mind Sculptor", "mythic", "Legendary Planeswalker — Jace", 4.0, "U", "U", "wwk", "Worldwake");
        jaceWwk.setArtCropUri("https://cards.scryfall.io/art_crop/jace-wwk.jpg");

        Card jace2xm = card("Jace, the Mind Sculptor", "mythic", "Legendary Planeswalker — Jace", 4.0, "U", "U", "2xm", "Double Masters");
        jace2xm.setArtCropUri("https://cards.scryfall.io/art_crop/jace-2xm.jpg");

        Card jaceNoArt = card("Jace, Unraveler of Secrets", "mythic", "Legendary Planeswalker — Jace", 5.0, "U", "U", "soi", "Shadows over Innistrad");
        jaceNoArt.setArtCropUri(null);

        Card jaceSpell = card("Jace's Ingenuity", "uncommon", "Instant", 5.0, "U", "U", "m15", "Magic 2015");
        jaceSpell.setArtCropUri("https://cards.scryfall.io/art_crop/ingenuity.jpg");

        Card legendaryLandDfc = card("Jace's Sanctum // Elemental", "rare", "Legendary Land // Creature — Elemental", 0.0, null, null, "tst", "Test");
        legendaryLandDfc.setArtCropUri("https://cards.scryfall.io/art_crop/dfc.jpg");

        Card misterSinister = card("Endrek Sahr, Master Breeder", "rare", "Legendary Creature — Human Wizard", 5.0, "B", "B", "sld", "Secret Lair Drop");
        misterSinister.setFlavorName("Mister Sinister, Hubris Unbound");
        misterSinister.setArtCropUri("https://cards.scryfall.io/art_crop/sinister.jpg");

        cardRepository.saveAll(List.of(jaceWwk, jace2xm, jaceNoArt, jaceSpell, legendaryLandDfc, misterSinister));

        List<CardResponse> jaceResults = cardService.searchAvatarCards("jace", 0, 24);
        assertEquals(2, jaceResults.size());
        assertEquals(List.of("2xm", "wwk"), jaceResults.stream().map(CardResponse::cardSet).toList());

        List<CardResponse> sinisterResults = cardService.searchAvatarCards("mister sinister", 0, 24);
        assertEquals(1, sinisterResults.size());
        assertEquals("Endrek Sahr, Master Breeder", sinisterResults.get(0).cardName());
        assertEquals("sld", sinisterResults.get(0).cardSet());
    }

    private Card card(
        String name,
        String rarity,
        String type,
        Double cmc,
        String colors,
        String colorIdentity,
        String set,
        String setName
    ) {
        Card c = new Card();
        c.setScryfallId(UUID.randomUUID());
        c.setCardName(name);
        c.setCardRarity(rarity);
        c.setCardType(type);
        c.setCmc(cmc);
        c.setCardColors(colors);
        c.setCardColorIdentity(colorIdentity);
        c.setCardSet(set);
        c.setCardSetName(setName);
        return c;
    }
}
