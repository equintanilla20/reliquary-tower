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
