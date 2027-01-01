package org.eqdev.server.controller;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.LegalityEntryResponse;
import org.eqdev.server.service.CardService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest(CardGraphQLController.class)
class CardGraphQLControllerTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private CardService cardService;

    @Test
    void searchCardsByName_ShouldUseDefaultPaginationAndSerializeNullableFields() {
        UUID scryfallId = UUID.fromString("0200a8c5-3293-48d0-a523-ba148680f588");
        CardResponse solRing = new CardResponse(
            10L, scryfallId, "Sol Ring", "uncommon", "Artifact", 1.0,
            null, null, "cmd", "Commander", null, "{T}: Add {C}{C}.",
            List.of(new LegalityEntryResponse("commander", "legal")),
            "Mike Bierek", null, null, null, null, null, null
        );
        when(cardService.searchCardsByName("Sol Ring", 0, 20)).thenReturn(List.of(solRing));

        graphQlTester.document("""
                query {
                    searchCardsByName(cardName: "Sol Ring") {
                        cardId
                        scryfallId
                        cardName
                        cardColors
                        legalities {
                            format
                            status
                        }
                    }
                }
                """)
            .execute()
            .path("searchCardsByName[0].cardId").entity(String.class).isEqualTo("10")
            .path("searchCardsByName[0].scryfallId").entity(String.class).isEqualTo(scryfallId.toString())
            .path("searchCardsByName[0].cardName").entity(String.class).isEqualTo("Sol Ring")
            .path("searchCardsByName[0].cardColors").valueIsNull()
            .path("searchCardsByName[0].legalities[0].format").entity(String.class).isEqualTo("commander");

        verify(cardService).searchCardsByName("Sol Ring", 0, 20);
    }

    @Test
    void cardByCardId_ShouldReturnCard() {
        CardResponse bolt = new CardResponse(
            42L, null, "Lightning Bolt", null, "161", "common", "Instant", "{R}", 1.0,
            "R", "R", "lea", "Alpha", null, "Deal 3 damage to any target.",
            List.of(), "Christopher Rush", null, null, null, null, null, null
        );
        when(cardService.getCardById(42L)).thenReturn(Optional.of(bolt));

        graphQlTester.document("""
                query {
                    cardByCardId(cardId: "42") {
                        cardId
                        cardName
                        manaCost
                        cardSet
                    }
                }
                """)
            .execute()
            .path("cardByCardId.cardName").entity(String.class).isEqualTo("Lightning Bolt")
            .path("cardByCardId.manaCost").entity(String.class).isEqualTo("{R}")
            .path("cardByCardId.cardSet").entity(String.class).isEqualTo("lea");
    }

    @Test
    void cardPrintings_ShouldReturnAllPrintingsForCardName() {
        CardResponse cmdRing = new CardResponse(
            10L, null, "Sol Ring", "uncommon", "Artifact", 1.0,
            null, null, "cmd", "Commander", null, null, List.of(), "Mike Bierek", null, null, null, null, null, null
        );
        CardResponse leaRing = new CardResponse(
            11L, null, "Sol Ring", "uncommon", "Artifact", 1.0,
            null, null, "lea", "Alpha", null, null, List.of(), "Mark Tedin", null, null, null, null, null, null
        );
        when(cardService.getCardPrintings("Sol Ring")).thenReturn(List.of(cmdRing, leaRing));

        graphQlTester.document("""
                query {
                    cardPrintings(cardName: "Sol Ring") {
                        cardId
                        cardSet
                        artist
                    }
                }
                """)
            .execute()
            .path("cardPrintings[0].cardId").entity(String.class).isEqualTo("10")
            .path("cardPrintings[0].cardSet").entity(String.class).isEqualTo("cmd")
            .path("cardPrintings[1].cardId").entity(String.class).isEqualTo("11")
            .path("cardPrintings[1].cardSet").entity(String.class).isEqualTo("lea");

        verify(cardService).getCardPrintings("Sol Ring");
    }

    @Test
    void searchAvatarCards_ShouldUseDefaultPaginationAndReturnEligiblePrintings() {
        CardResponse jace = new CardResponse(
            50L, null, "Jace, the Mind Sculptor", "mythic", "Legendary Planeswalker — Jace", 4.0,
            "U", "U", "2xm", "Double Masters", null, null, List.of(), "Chris Rallis",
            null, null, null, null, "https://cards.scryfall.io/art_crop/jace-2xm.jpg", null
        );
        when(cardService.searchAvatarCards("jace", 0, 24)).thenReturn(List.of(jace));

        graphQlTester.document("""
                query {
                    searchAvatarCards(query: "jace") {
                        cardId
                        cardName
                        cardSet
                        artCropUri
                    }
                }
                """)
            .execute()
            .path("searchAvatarCards[0].cardId").entity(String.class).isEqualTo("50")
            .path("searchAvatarCards[0].cardSet").entity(String.class).isEqualTo("2xm")
            .path("searchAvatarCards[0].artCropUri").entity(String.class)
            .isEqualTo("https://cards.scryfall.io/art_crop/jace-2xm.jpg");

        verify(cardService).searchAvatarCards("jace", 0, 24);
    }
}
