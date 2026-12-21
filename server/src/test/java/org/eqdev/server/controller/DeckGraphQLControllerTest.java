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
import org.eqdev.server.dto.response.ColorCountResponse;
import org.eqdev.server.dto.response.DeckCardOwnershipResponse;
import org.eqdev.server.dto.response.DeckCardResponse;
import org.eqdev.server.dto.response.DeckImportResultResponse;
import org.eqdev.server.dto.response.DeckOwnershipSummaryResponse;
import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.dto.response.DeckStatsResponse;
import org.eqdev.server.dto.response.DeckValidationResponse;
import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ManaCurveBucketResponse;
import org.eqdev.server.dto.response.TypeCountResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckVisibility;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.security.WithMockJwt;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckAnalyticsService;
import org.eqdev.server.service.DeckImportExportService;
import org.eqdev.server.service.DeckService;
import org.eqdev.server.service.DeckValidationService;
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

    @MockitoBean
    private DeckValidationService deckValidationService;

    @MockitoBean
    private DeckAnalyticsService deckAnalyticsService;

    @MockitoBean
    private DeckImportExportService deckImportExportService;

    @Test
    void deckById_WithNestedCardDetailsAcrossZones_ShouldBatchLoadCardsInSingleCall() {
        DeckResponse deck = new DeckResponse(
            1L,
            "Izzet Prowess",
            DeckFormat.STANDARD,
            DeckVisibility.PUBLIC,
            "mtg_pro",
            "2026-12-01T12:00:00",
            "2026-12-01T12:00:00",
            "Standard league list",
            List.of(
                new DeckCardResponse(100L, 3, DeckZone.MAINBOARD),
                new DeckCardResponse(100L, 1, DeckZone.SIDEBOARD),
                new DeckCardResponse(200L, 4, DeckZone.MAINBOARD)
            )
        );
        CardResponse bolt = new CardResponse(
            100L, null, "Lightning Bolt", "common", "Instant", 1.0,
            "R", "R", "lea", "Alpha", null, null, List.of(), null, null, null, null, null, null, null
        );
        CardResponse swiftspear = new CardResponse(
            200L, null, "Monastery Swiftspear", "uncommon", "Creature", 1.0,
            "R", "R", "ktk", "Khans of Tarkir", "Haste,Prowess", null, List.of(), null, null, null, null, null, null, null
        );

        when(deckService.getDeckById(1L, null, false)).thenReturn(deck);
        when(cardService.getCardsByIds(Set.of(100L, 200L))).thenReturn(Map.of(100L, bolt, 200L, swiftspear));

        graphQlTester.document("""
                query {
                    deckById(deckId: "1") {
                        deckId
                        deckName
                        format
                        visibility
                        username
                        notes
                        cards {
                            cardId
                            quantity
                            zone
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
            .path("deckById.format").entity(DeckFormat.class).isEqualTo(DeckFormat.STANDARD)
            .path("deckById.visibility").entity(DeckVisibility.class).isEqualTo(DeckVisibility.PUBLIC)
            .path("deckById.cards[0].zone").entity(DeckZone.class).isEqualTo(DeckZone.MAINBOARD)
            .path("deckById.cards[0].card.cardName").entity(String.class).isEqualTo("Lightning Bolt")
            .path("deckById.cards[1].zone").entity(DeckZone.class).isEqualTo(DeckZone.SIDEBOARD)
            .path("deckById.cards[1].card.cardName").entity(String.class).isEqualTo("Lightning Bolt")
            .path("deckById.cards[2].card.cardName").entity(String.class).isEqualTo("Monastery Swiftspear");

        verify(cardService, times(1)).getCardsByIds(Set.of(100L, 200L));
    }

    @Test
    @WithMockJwt(userId = 99L, username = "admin", roles = {"ROLE_ADMIN"})
    void allDecks_WithoutCardSubfield_ShouldNotInvokeCardBatchLoader() {
        DeckResponse deck = new DeckResponse(
            1L, "Mono Red", DeckFormat.CASUAL, DeckVisibility.PUBLIC, "mtg_pro", null, null, null,
            List.of(new DeckCardResponse(100L, 4, DeckZone.MAINBOARD))
        );
        when(deckService.allDecks()).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    allDecks {
                        deckId
                        deckName
                        format
                        visibility
                        username
                        cards {
                            cardId
                            quantity
                            zone
                        }
                    }
                }
                """)
            .execute()
            .path("allDecks[0].deckName").entity(String.class).isEqualTo("Mono Red")
            .path("allDecks[0].format").entity(DeckFormat.class).isEqualTo(DeckFormat.CASUAL)
            .path("allDecks[0].visibility").entity(DeckVisibility.class).isEqualTo(DeckVisibility.PUBLIC)
            .path("allDecks[0].cards[0].quantity").entity(Integer.class).isEqualTo(4)
            .path("allDecks[0].cards[0].zone").entity(DeckZone.class).isEqualTo(DeckZone.MAINBOARD);

        verify(cardService, never()).getCardsByIds(anyCollection());
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void createDeck_WithFormatAndVisibility_ShouldDelegateCorrectly() {
        DeckResponse cmdDeck = new DeckResponse(
            2L, "Ur-Dragon", DeckFormat.COMMANDER, DeckVisibility.PRIVATE, "mtg_pro", null, null, null, List.of()
        );
        when(deckService.createDeck("Ur-Dragon", 1L, DeckFormat.COMMANDER, DeckVisibility.PRIVATE)).thenReturn(cmdDeck);

        graphQlTester.document("""
                mutation {
                    createDeck(deckName: "Ur-Dragon", format: COMMANDER, visibility: PRIVATE) {
                        deckId
                        deckName
                        format
                        visibility
                    }
                }
                """)
            .execute()
            .path("createDeck.format").entity(DeckFormat.class).isEqualTo(DeckFormat.COMMANDER)
            .path("createDeck.visibility").entity(DeckVisibility.class).isEqualTo(DeckVisibility.PRIVATE);

        verify(deckService).createDeck("Ur-Dragon", 1L, DeckFormat.COMMANDER, DeckVisibility.PRIVATE);
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void updateDeck_WithNotesFormatAndVisibility_ShouldUseAuthenticatedUserId() {
        DeckResponse updated = new DeckResponse(
            1L, "Updated Deck", DeckFormat.STANDARD, DeckVisibility.PRIVATE, "mtg_pro", null, null, "New notes", List.of()
        );
        when(deckService.updateDeck(1L, "Updated Deck", 1L, DeckFormat.STANDARD, "New notes", DeckVisibility.PRIVATE))
            .thenReturn(updated);

        graphQlTester.document("""
                mutation {
                    updateDeck(deckId: "1", deckName: "Updated Deck", format: STANDARD, notes: "New notes", visibility: PRIVATE) {
                        deckName
                        format
                        visibility
                        notes
                    }
                }
                """)
            .execute()
            .path("updateDeck.deckName").entity(String.class).isEqualTo("Updated Deck")
            .path("updateDeck.format").entity(DeckFormat.class).isEqualTo(DeckFormat.STANDARD)
            .path("updateDeck.visibility").entity(DeckVisibility.class).isEqualTo(DeckVisibility.PRIVATE)
            .path("updateDeck.notes").entity(String.class).isEqualTo("New notes");
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void moveCardZone_ShouldDelegateToDeckService() {
        DeckResponse moved = new DeckResponse(
            1L, "Burn", DeckFormat.STANDARD, DeckVisibility.PUBLIC, "mtg_pro", null, null, null,
            List.of(new DeckCardResponse(100L, 2, DeckZone.SIDEBOARD))
        );
        when(deckService.moveCardZone(1L, 100L, DeckZone.MAINBOARD, DeckZone.SIDEBOARD, 2, 1L)).thenReturn(moved);

        graphQlTester.document("""
                mutation {
                    moveCardZone(deckId: "1", cardId: "100", fromZone: MAINBOARD, toZone: SIDEBOARD, quantity: 2) {
                        cards {
                            cardId
                            quantity
                            zone
                        }
                    }
                }
                """)
            .execute()
            .path("moveCardZone.cards[0].zone").entity(DeckZone.class).isEqualTo(DeckZone.SIDEBOARD)
            .path("moveCardZone.cards[0].quantity").entity(Integer.class).isEqualTo(2);
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void changeDeckCardPrinting_DefaultZone_ShouldSwapToNewPrinting() {
        DeckResponse swapped = new DeckResponse(
            1L, "Burn", DeckFormat.COMMANDER, DeckVisibility.PUBLIC, "mtg_pro", null, null, null,
            List.of(new DeckCardResponse(200L, 1, DeckZone.MAINBOARD))
        );
        when(deckService.changeDeckCardPrinting(1L, 100L, 200L, DeckZone.MAINBOARD, null, 1L)).thenReturn(swapped);

        graphQlTester.document("""
                mutation {
                    changeDeckCardPrinting(deckId: "1", oldCardId: "100", newCardId: "200") {
                        cards {
                            cardId
                            quantity
                            zone
                        }
                    }
                }
                """)
            .execute()
            .path("changeDeckCardPrinting.cards[0].cardId").entity(String.class).isEqualTo("200")
            .path("changeDeckCardPrinting.cards[0].zone").entity(DeckZone.class).isEqualTo(DeckZone.MAINBOARD);

        verify(deckService).changeDeckCardPrinting(1L, 100L, 200L, DeckZone.MAINBOARD, null, 1L);
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void myDecks_ShouldFetchDecksForAuthenticatedUser() {
        DeckResponse deck = new DeckResponse(
            1L, "Dimir Control", DeckFormat.STANDARD, DeckVisibility.PUBLIC, "mtg_pro", null, null, null, List.of()
        );
        when(deckService.allDecksForUserId(1L)).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    myDecks {
                        deckId
                        deckName
                        format
                        visibility
                    }
                }
                """)
            .execute()
            .path("myDecks[0].deckName").entity(String.class).isEqualTo("Dimir Control")
            .path("myDecks[0].format").entity(DeckFormat.class).isEqualTo(DeckFormat.STANDARD)
            .path("myDecks[0].visibility").entity(DeckVisibility.class).isEqualTo(DeckVisibility.PUBLIC);
    }

    @Test
    void validateDeck_ShouldReturnZoneCountsAndViolations() {
        DeckValidationResponse validation = new DeckValidationResponse(
            false,
            DeckFormat.COMMANDER,
            98,
            0,
            1,
            3,
            List.of(
                DeckViolationResponse.deckLevel(
                    ViolationCode.DECK_SIZE_TOO_SMALL,
                    "Commander decks must have exactly 100 cards across COMMANDER and MAINBOARD (currently 99)",
                    DeckZone.MAINBOARD
                ),
                DeckViolationResponse.cardLevel(
                    ViolationCode.COLOR_IDENTITY_VIOLATION,
                    "'Lightning Bolt' has color identity R outside the commander's color identity (U)",
                    100L,
                    "Lightning Bolt",
                    DeckZone.MAINBOARD
                )
            )
        );
        when(deckValidationService.validateDeck(1L, null, false)).thenReturn(validation);

        graphQlTester.document("""
                query {
                    validateDeck(deckId: "1") {
                        valid
                        format
                        mainboardCount
                        sideboardCount
                        commanderCount
                        maybeboardCount
                        violations {
                            code
                            message
                            cardId
                            cardName
                            zone
                        }
                    }
                }
                """)
            .execute()
            .path("validateDeck.valid").entity(Boolean.class).isEqualTo(false)
            .path("validateDeck.format").entity(DeckFormat.class).isEqualTo(DeckFormat.COMMANDER)
            .path("validateDeck.mainboardCount").entity(Integer.class).isEqualTo(98)
            .path("validateDeck.commanderCount").entity(Integer.class).isEqualTo(1)
            .path("validateDeck.maybeboardCount").entity(Integer.class).isEqualTo(3)
            .path("validateDeck.violations[0].code").entity(ViolationCode.class).isEqualTo(ViolationCode.DECK_SIZE_TOO_SMALL)
            .path("validateDeck.violations[1].code").entity(ViolationCode.class).isEqualTo(ViolationCode.COLOR_IDENTITY_VIOLATION)
            .path("validateDeck.violations[1].cardName").entity(String.class).isEqualTo("Lightning Bolt");
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void deckOwnership_ShouldReturnSummaryForAuthenticatedUser() {
        DeckOwnershipSummaryResponse ownership = new DeckOwnershipSummaryResponse(
            4,
            2,
            2,
            50.0,
            List.of(new DeckCardOwnershipResponse(100L, "Lightning Bolt", DeckZone.MAINBOARD, 4, 2, 1, 2))
        );
        when(deckAnalyticsService.getDeckOwnership(1L, 1L, false)).thenReturn(ownership);

        graphQlTester.document("""
                query {
                    deckOwnership(deckId: "1") {
                        totalNeeded
                        totalOwned
                        totalMissing
                        completionPercent
                        cards {
                            cardId
                            cardName
                            zone
                            needed
                            ownedAnyPrinting
                            ownedExactPrinting
                            missing
                        }
                    }
                }
                """)
            .execute()
            .path("deckOwnership.totalNeeded").entity(Integer.class).isEqualTo(4)
            .path("deckOwnership.totalOwned").entity(Integer.class).isEqualTo(2)
            .path("deckOwnership.completionPercent").entity(Double.class).isEqualTo(50.0)
            .path("deckOwnership.cards[0].ownedAnyPrinting").entity(Integer.class).isEqualTo(2)
            .path("deckOwnership.cards[0].ownedExactPrinting").entity(Integer.class).isEqualTo(1);
    }

    @Test
    void deckStats_ShouldReturnAnalyticsBreakdown() {
        DeckStatsResponse stats = new DeckStatsResponse(
            59, 0, 1, 2, 2.5,
            List.of(new ManaCurveBucketResponse(1, 10), new ManaCurveBucketResponse(2, 12)),
            List.of(new ColorCountResponse("W", 0), new ColorCountResponse("R", 22)),
            List.of(new TypeCountResponse("Instant", 12), new TypeCountResponse("Land", 24))
        );
        when(deckAnalyticsService.getDeckStats(1L, null, false)).thenReturn(stats);

        graphQlTester.document("""
                query {
                    deckStats(deckId: "1") {
                        mainboardCount
                        commanderCount
                        averageCmc
                        manaCurve { cmc count }
                        colorDistribution { color count }
                        typeBreakdown { type count }
                    }
                }
                """)
            .execute()
            .path("deckStats.mainboardCount").entity(Integer.class).isEqualTo(59)
            .path("deckStats.averageCmc").entity(Double.class).isEqualTo(2.5)
            .path("deckStats.manaCurve[0].cmc").entity(Integer.class).isEqualTo(1)
            .path("deckStats.typeBreakdown[0].type").entity(String.class).isEqualTo("Instant");
    }

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_pro")
    void importDeckList_ShouldDelegateAndReturnResult() {
        DeckResponse deck = new DeckResponse(
            1L, "Burn", DeckFormat.STANDARD, DeckVisibility.PUBLIC, "mtg_pro", null, null, null,
            List.of(new DeckCardResponse(100L, 4, DeckZone.MAINBOARD))
        );
        DeckImportResultResponse importResult = new DeckImportResultResponse(deck, 4, List.of("1 Unknown Card"));
        when(deckImportExportService.importDeckList(1L, "4 Lightning Bolt\n1 Unknown Card", false, 1L))
            .thenReturn(importResult);

        graphQlTester.document("""
                mutation($text: String!) {
                    importDeckList(deckId: "1", text: $text) {
                        importedCount
                        unmatchedLines
                        deck {
                            deckName
                            cards { cardId quantity zone }
                        }
                    }
                }
                """)
            .variable("text", "4 Lightning Bolt\n1 Unknown Card")
            .execute()
            .path("importDeckList.importedCount").entity(Integer.class).isEqualTo(4)
            .path("importDeckList.unmatchedLines[0]").entity(String.class).isEqualTo("1 Unknown Card")
            .path("importDeckList.deck.cards[0].cardId").entity(String.class).isEqualTo("100");
    }

    @Test
    void exportDeckList_ShouldReturnFormattedText() {
        when(deckImportExportService.exportDeckList(1L, null, false)).thenReturn("Deck\n4 Lightning Bolt (FDN)");

        graphQlTester.document("""
                query {
                    exportDeckList(deckId: "1")
                }
                """)
            .execute()
            .path("exportDeckList").entity(String.class).isEqualTo("Deck\n4 Lightning Bolt (FDN)");
    }

    @Test
    void publicDecks_ShouldDelegateWithDefaultsAndOptionalFilters() {
        DeckResponse deck = new DeckResponse(
            12L, "Atraxa Superfriends", DeckFormat.COMMANDER, DeckVisibility.PUBLIC, "mtg_pro",
            "2026-12-20T01:00:00", "2026-12-20T01:00:00", null, List.of()
        );
        when(deckService.publicDecks("atraxa", DeckFormat.COMMANDER, 0, 20)).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    publicDecks(query: "atraxa", format: COMMANDER) {
                        deckId
                        deckName
                        format
                        visibility
                        username
                    }
                }
                """)
            .execute()
            .path("publicDecks[0].deckId").entity(String.class).isEqualTo("12")
            .path("publicDecks[0].deckName").entity(String.class).isEqualTo("Atraxa Superfriends")
            .path("publicDecks[0].format").entity(DeckFormat.class).isEqualTo(DeckFormat.COMMANDER);

        verify(deckService).publicDecks("atraxa", DeckFormat.COMMANDER, 0, 20);
    }

    @Test
    void publicDecksContainingCard_ShouldDelegateWithDefaults() {
        DeckResponse deck = new DeckResponse(
            15L, "Mono Red Burn", DeckFormat.STANDARD, DeckVisibility.PUBLIC, "mtg_pro",
            "2026-12-20T02:00:00", "2026-12-20T02:00:00", null, List.of()
        );
        when(deckService.publicDecksContainingCard("Lightning Bolt", 0, 10)).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    publicDecksContainingCard(cardName: "Lightning Bolt") {
                        deckId
                        deckName
                    }
                }
                """)
            .execute()
            .path("publicDecksContainingCard[0].deckId").entity(String.class).isEqualTo("15")
            .path("publicDecksContainingCard[0].deckName").entity(String.class).isEqualTo("Mono Red Burn");

        verify(deckService).publicDecksContainingCard("Lightning Bolt", 0, 10);
    }
}
