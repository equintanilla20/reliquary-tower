package org.eqdev.server.controller;

import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Set;

import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.DeckCardResponse;
import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.security.WithMockJwt;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest(DeckGraphQLController.class)
class DeckGraphQLControllerTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private DeckService deckService;

    @MockitoBean
    private CardService cardService;

    @Test
    void deckById_WithNestedCardDetails_ShouldBatchLoadCardsInSingleCall() {
        DeckResponse deck = new DeckResponse(
            1L,
            "Izzet Prowess",
            "mtg_pro",
            "2026-12-01T12:00:00",
            "2026-12-01T12:00:00",
            "Modern league list",
            List.of(new DeckCardResponse(100L, 4), new DeckCardResponse(200L, 4))
        );
        CardResponse bolt = new CardResponse(
            100L, null, "Lightning Bolt", "common", "Instant", 1.0,
            "R", "R", "lea", "Alpha", null, null, List.of(), null, null, null, null, null, null, null
        );
        CardResponse swiftspear = new CardResponse(
            200L, null, "Monastery Swiftspear", "uncommon", "Creature", 1.0,
            "R", "R", "ktk", "Khans of Tarkir", "Haste,Prowess", null, List.of(), null, null, null, null, null, null, null
        );

        when(deckService.getDeckById(1L)).thenReturn(deck);
        when(cardService.getCardsByIds(Set.of(100L, 200L))).thenReturn(Map.of(100L, bolt, 200L, swiftspear));

        graphQlTester.document("""
                query {
                    deckById(deckId: "1") {
                        deckId
                        deckName
                        username
                        notes
                        cards {
                            cardId
                            quantity
                            card {
                                cardName
                                cardSet
                            }
                        }
                    }
                }
                """)
            .execute()
            .path("deckById.username").entity(String.class).isEqualTo("mtg_pro")
            .path("deckById.cards[0].card.cardName").entity(String.class).isEqualTo("Lightning Bolt")
            .path("deckById.cards[1].card.cardName").entity(String.class).isEqualTo("Monastery Swiftspear");

        verify(cardService, times(1)).getCardsByIds(Set.of(100L, 200L));
    }

    @Test
    @WithMockJwt(userId = 99L, username = "admin", roles = {"ROLE_ADMIN"})
    void allDecks_WithoutCardSubfield_ShouldNotInvokeCardBatchLoader() {
        DeckResponse deck = new DeckResponse(
            1L, "Mono Red", "mtg_pro", null, null, null,
            List.of(new DeckCardResponse(100L, 4))
        );
        when(deckService.allDecks()).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    allDecks {
                        deckId
                        deckName
                        username
                        cards {
                            cardId
                            quantity
                        }
                    }
                }
                """)
            .execute()
            .path("allDecks[0].deckName").entity(String.class).isEqualTo("Mono Red")
            .path("allDecks[0].cards[0].quantity").entity(Integer.class).isEqualTo(4);

        verify(cardService, never()).getCardsByIds(anyCollection());
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void updateDeck_WithNotes_ShouldUseAuthenticatedUserId() {
        DeckResponse updated = new DeckResponse(
            1L, "Updated Deck", "mtg_pro", null, null, "New notes", List.of()
        );
        when(deckService.updateDeck(1L, "Updated Deck", 1L, "New notes")).thenReturn(updated);

        graphQlTester.document("""
                mutation {
                    updateDeck(deckId: "1", deckName: "Updated Deck", notes: "New notes") {
                        deckName
                        notes
                    }
                }
                """)
            .execute()
            .path("updateDeck.deckName").entity(String.class).isEqualTo("Updated Deck")
            .path("updateDeck.notes").entity(String.class).isEqualTo("New notes");
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void myDecks_ShouldFetchDecksForAuthenticatedUser() {
        DeckResponse deck = new DeckResponse(1L, "Dimir Control", "mtg_pro", null, null, null, List.of());
        when(deckService.allDecksForUserId(1L)).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    myDecks {
                        deckId
                        deckName
                    }
                }
                """)
            .execute()
            .path("myDecks[0].deckName").entity(String.class).isEqualTo("Dimir Control");
    }
}
