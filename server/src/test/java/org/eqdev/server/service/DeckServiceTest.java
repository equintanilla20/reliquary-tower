package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.exception.CardNotFoundException;
import org.eqdev.server.exception.DeckAccessDeniedException;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.*;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.DeckRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;

@ExtendWith(MockitoExtension.class)
class DeckServiceTest {

    @Mock
    private DeckRepository deckRepository;

    @Mock
    private CardRepository cardRepository;

    @Mock
    private AppUserRepository appUserRepository;

    @InjectMocks
    private DeckService deckService;

    private Deck testDeck;
    private Card testCard;
    private AppUser testUser;

    @BeforeEach
    void setUp() {
        testUser = new AppUser();
        testUser.setId(1L);
        testUser.setUsername("mtg_pro");

        testDeck = new Deck();
        testDeck.setDeckId(1L);
        testDeck.setDeckName("Sultai Midrange");
        testDeck.setUser(testUser);
        testDeck.setDeckCards(new ArrayList<>());

        testCard = new Card();
        testCard.setCardId(100L);
        testCard.setCardName("Lightning Bolt");
    }

    @Test
    void addCardToDeck_NewCard_ShouldCreateDeckCard() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(cardRepository.findById(100L)).thenReturn(Optional.of(testCard));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse result = deckService.addCardToDeck(1L, 100L, 4, 1L);

        assertEquals("mtg_pro", result.username());
        assertEquals(1, result.cards().size());
        assertEquals(100L, result.cards().get(0).cardId());
        assertEquals(4, result.cards().get(0).quantity());
        verify(deckRepository, times(1)).save(testDeck);
    }

    @Test
    void addCardToDeck_ExistingCard_ShouldIncrementQuantity() {
        DeckCard existingEntry = new DeckCard(testDeck, testCard, 1);
        testDeck.getDeckCards().add(existingEntry);

        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(cardRepository.findById(100L)).thenReturn(Optional.of(testCard));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse result = deckService.addCardToDeck(1L, 100L, 3, 1L);

        assertEquals(1, result.cards().size());
        assertEquals(4, result.cards().get(0).quantity());
    }

    @Test
    void removeCardFromDeck_ReduceQuantity_ShouldWork() {
        DeckCard existingEntry = new DeckCard(testDeck, testCard, 4);
        testDeck.getDeckCards().add(existingEntry);

        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse result = deckService.removeCardFromDeck(1L, 100L, 1, 1L);

        assertEquals(3, result.cards().get(0).quantity());
    }

    @Test
    void removeCardFromDeck_RemoveAll_ShouldOrphanEntry() {
        DeckCard existingEntry = new DeckCard(testDeck, testCard, 1);
        testDeck.getDeckCards().add(existingEntry);

        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse result = deckService.removeCardFromDeck(1L, 100L, 1, 1L);

        assertTrue(result.cards().isEmpty());
    }

    @Test
    void addCardToDeck_WrongUser_ShouldThrowDeckAccessDeniedException() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));

        assertThrows(DeckAccessDeniedException.class, () -> {
            deckService.addCardToDeck(1L, 100L, 1, 999L);
        });
    }

    @Test
    void deleteDeck_WrongUser_ShouldThrowDeckAccessDeniedException() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));

        assertThrows(DeckAccessDeniedException.class, () -> {
            deckService.deleteDeck(1L, 999L);
        });
        verify(deckRepository, never()).deleteById(any());
    }

    @Test
    void getDeckById_MissingDeck_ShouldThrowDeckNotFoundException() {
        when(deckRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(DeckNotFoundException.class, () -> {
            deckService.getDeckById(999L);
        });
    }

    @Test
    void addCardToDeck_MissingCard_ShouldThrowCardNotFoundException() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(cardRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(CardNotFoundException.class, () -> {
            deckService.addCardToDeck(1L, 999L, 1, 1L);
        });
    }

    @Test
    void updateDeck_WithNotes_ShouldUpdateNameAndNotes() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse result = deckService.updateDeck(1L, "Golgari Rock", 1L, "Sideboard needs Graveyard hate");

        assertEquals("Golgari Rock", result.deckName());
        assertEquals("Sideboard needs Graveyard hate", result.notes());
        assertEquals(DeckFormat.CASUAL, result.format());
    }

    @Test
    void createDeck_WithCommanderFormat_ShouldPersistFormat() {
        when(appUserRepository.findById(1L)).thenReturn(Optional.of(testUser));
        when(deckRepository.save(any(Deck.class))).thenAnswer(inv -> {
            Deck saved = inv.getArgument(0);
            saved.setDeckId(10L);
            return saved;
        });

        DeckResponse result = deckService.createDeck("Atraxa Superfriends", 1L, DeckFormat.COMMANDER);

        assertEquals(DeckFormat.COMMANDER, result.format());
        assertEquals("Atraxa Superfriends", result.deckName());
    }

    @Test
    void updateDeck_WithFormat_ShouldUpdateFormatAndPreserveWhenNull() {
        testDeck.setFormat(DeckFormat.STANDARD);
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse preserved = deckService.updateDeck(1L, "Renamed", 1L, null, null);
        assertEquals(DeckFormat.STANDARD, preserved.format());

        DeckResponse changed = deckService.updateDeck(1L, "Renamed", 1L, DeckFormat.COMMANDER, null);
        assertEquals(DeckFormat.COMMANDER, changed.format());
    }

    @Test
    void addAndRemoveCard_AcrossDifferentZones_ShouldTrackZonesIndependently() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(cardRepository.findById(100L)).thenReturn(Optional.of(testCard));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        deckService.addCardToDeck(1L, 100L, 3, DeckZone.MAINBOARD, 1L);
        DeckResponse afterSideboard = deckService.addCardToDeck(1L, 100L, 1, DeckZone.SIDEBOARD, 1L);

        assertEquals(2, afterSideboard.cards().size());

        DeckResponse afterRemoval = deckService.removeCardFromDeck(1L, 100L, 1, DeckZone.SIDEBOARD, 1L);
        assertEquals(1, afterRemoval.cards().size());
        assertEquals(DeckZone.MAINBOARD, afterRemoval.cards().get(0).zone());
        assertEquals(3, afterRemoval.cards().get(0).quantity());
    }

    @Test
    void moveCardZone_PartialAndMerge_ShouldSplitAndCombineQuantities() {
        testDeck.getDeckCards().add(new DeckCard(testDeck, testCard, 4, DeckZone.MAINBOARD));
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        DeckResponse split = deckService.moveCardZone(1L, 100L, DeckZone.MAINBOARD, DeckZone.SIDEBOARD, 1, 1L);
        assertEquals(2, split.cards().size());
        assertEquals(3, split.cards().stream().filter(c -> c.zone() == DeckZone.MAINBOARD).findFirst().orElseThrow().quantity());
        assertEquals(1, split.cards().stream().filter(c -> c.zone() == DeckZone.SIDEBOARD).findFirst().orElseThrow().quantity());

        DeckResponse merged = deckService.moveCardZone(1L, 100L, DeckZone.MAINBOARD, DeckZone.SIDEBOARD, null, 1L);
        assertEquals(1, merged.cards().size());
        assertEquals(DeckZone.SIDEBOARD, merged.cards().get(0).zone());
        assertEquals(4, merged.cards().get(0).quantity());
    }

    @Test
    void moveCardZone_SameZone_ShouldBeNoOp() {
        testDeck.getDeckCards().add(new DeckCard(testDeck, testCard, 4, DeckZone.MAINBOARD));
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));

        DeckResponse result = deckService.moveCardZone(1L, 100L, DeckZone.MAINBOARD, DeckZone.MAINBOARD, 2, 1L);
        assertEquals(1, result.cards().size());
        assertEquals(4, result.cards().get(0).quantity());
        verify(deckRepository, never()).save(any());
    }

    @Test
    void changeDeckCardPrinting_SameNameFullAndPartialSwap_ShouldSwapAndMerge() {
        Card altBolt = new Card();
        altBolt.setCardId(200L);
        altBolt.setCardName("lightning bolt");
        altBolt.setCardSet("m11");

        testDeck.getDeckCards().add(new DeckCard(testDeck, testCard, 4, DeckZone.MAINBOARD));
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(cardRepository.findById(200L)).thenReturn(Optional.of(altBolt));
        when(deckRepository.save(any(Deck.class))).thenReturn(testDeck);

        // Partial swap: 1 of 4 becomes printing 200
        DeckResponse partial = deckService.changeDeckCardPrinting(1L, 100L, 200L, DeckZone.MAINBOARD, 1, 1L);
        assertEquals(2, partial.cards().size());
        assertEquals(3, partial.cards().stream().filter(c -> c.cardId().equals(100L)).findFirst().orElseThrow().quantity());
        assertEquals(1, partial.cards().stream().filter(c -> c.cardId().equals(200L)).findFirst().orElseThrow().quantity());

        // Swap remaining copies of 100 -> merges into existing 200 entry
        DeckResponse merged = deckService.changeDeckCardPrinting(1L, 100L, 200L, DeckZone.MAINBOARD, null, 1L);
        assertEquals(1, merged.cards().size());
        assertEquals(200L, merged.cards().get(0).cardId());
        assertEquals(4, merged.cards().get(0).quantity());
    }

    @Test
    void changeDeckCardPrinting_DifferentCardName_ShouldThrowIllegalArgumentException() {
        Card solRing = new Card();
        solRing.setCardId(300L);
        solRing.setCardName("Sol Ring");

        testDeck.getDeckCards().add(new DeckCard(testDeck, testCard, 4, DeckZone.MAINBOARD));
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));
        when(cardRepository.findById(300L)).thenReturn(Optional.of(solRing));

        assertThrows(IllegalArgumentException.class, () ->
            deckService.changeDeckCardPrinting(1L, 100L, 300L, DeckZone.MAINBOARD, null, 1L)
        );
        verify(deckRepository, never()).save(any());
    }

    @Test
    void changeDeckCardPrinting_WrongUser_ShouldThrowDeckAccessDeniedException() {
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));

        assertThrows(DeckAccessDeniedException.class, () ->
            deckService.changeDeckCardPrinting(1L, 100L, 200L, DeckZone.MAINBOARD, null, 999L)
        );
    }

    @Test
    void createAndUpdateDeck_VisibilityDefaultsToPublicAndTogglesCleanly() {
        when(appUserRepository.findById(1L)).thenReturn(Optional.of(testUser));
        when(deckRepository.save(any(Deck.class))).thenAnswer(inv -> inv.getArgument(0));

        DeckResponse defaultDeck = deckService.createDeck("Public Brew", 1L, DeckFormat.STANDARD);
        assertEquals(DeckVisibility.PUBLIC, defaultDeck.visibility());

        DeckResponse privateDeck = deckService.createDeck("Secret Tech", 1L, DeckFormat.STANDARD, DeckVisibility.PRIVATE);
        assertEquals(DeckVisibility.PRIVATE, privateDeck.visibility());

        testDeck.setVisibility(DeckVisibility.PRIVATE);
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));

        DeckResponse preserved = deckService.updateDeck(1L, "Still Secret", 1L, null, null, null);
        assertEquals(DeckVisibility.PRIVATE, preserved.visibility());

        DeckResponse published = deckService.updateDeck(1L, "Now Public", 1L, null, null, DeckVisibility.PUBLIC);
        assertEquals(DeckVisibility.PUBLIC, published.visibility());
    }

    @Test
    void getDeckById_PrivateDeck_ShouldAllowOwnerAndAdminAndThrowNotFoundForOthers() {
        testDeck.setVisibility(DeckVisibility.PRIVATE);
        when(deckRepository.findById(1L)).thenReturn(Optional.of(testDeck));

        assertEquals("Sultai Midrange", deckService.getDeckById(1L, 1L, false).deckName());
        assertEquals("Sultai Midrange", deckService.getDeckById(1L, 999L, true).deckName());
        assertThrows(DeckNotFoundException.class, () -> deckService.getDeckById(1L, null, false));
        assertThrows(DeckNotFoundException.class, () -> deckService.getDeckById(1L, 2L, false));
    }

    @Test
    void allDecksForUser_PrivateDecks_ShouldBeHiddenFromNonOwnersAndVisibleToOwnerAndAdmin() {
        Deck publicDeck = new Deck();
        publicDeck.setDeckId(1L);
        publicDeck.setDeckName("Public List");
        publicDeck.setVisibility(DeckVisibility.PUBLIC);
        publicDeck.setUser(testUser);

        Deck privateDeck = new Deck();
        privateDeck.setDeckId(2L);
        privateDeck.setDeckName("Secret List");
        privateDeck.setVisibility(DeckVisibility.PRIVATE);
        privateDeck.setUser(testUser);

        when(deckRepository.findByUserUsernameAndVisibility("mtg_pro", DeckVisibility.PUBLIC))
            .thenReturn(java.util.List.of(publicDeck));
        when(deckRepository.findByUserUsername("mtg_pro"))
            .thenReturn(java.util.List.of(publicDeck, privateDeck));

        // Anonymous sees only public
        assertEquals(1, deckService.allDecksForUser("mtg_pro", null, false).size());
        // Other logged-in user sees only public
        assertEquals(1, deckService.allDecksForUser("mtg_pro", 2L, false).size());
        // Owner sees both
        assertEquals(2, deckService.allDecksForUser("mtg_pro", 1L, false).size());
        // Admin sees both
        assertEquals(2, deckService.allDecksForUser("mtg_pro", 99L, true).size());
    }

    @Test
    void publicDecks_ShouldQueryPublicDecksAndPreserveRecencyOrder() {
        Deck older = new Deck();
        older.setDeckId(10L);
        older.setDeckName("Older Deck");
        older.setFormat(DeckFormat.COMMANDER);
        older.setVisibility(DeckVisibility.PUBLIC);
        older.setUser(testUser);

        Deck newer = new Deck();
        newer.setDeckId(20L);
        newer.setDeckName("Newer Deck");
        newer.setFormat(DeckFormat.COMMANDER);
        newer.setVisibility(DeckVisibility.PUBLIC);
        newer.setUser(testUser);

        when(deckRepository.findDeckIdsByVisibilityAndFilters(
            DeckVisibility.PUBLIC,
            EnumSet.allOf(DeckFormat.class),
            "deck",
            PageRequest.of(0, 20)
        )).thenReturn(List.of(20L, 10L));
        when(deckRepository.findByDeckIdIn(List.of(20L, 10L))).thenReturn(List.of(older, newer));

        List<DeckResponse> result = deckService.publicDecks("  deck ", null, 0, 20);

        assertEquals(List.of(20L, 10L), result.stream().map(DeckResponse::deckId).toList());
    }

    @Test
    void publicDecksContainingCard_WhenEmpty_ShouldNotCallFindByDeckIdIn() {
        when(deckRepository.findDeckIdsByVisibilityAndCardName(
            DeckVisibility.PUBLIC,
            "Sol Ring",
            PageRequest.of(0, 10)
        )).thenReturn(List.of());

        List<DeckResponse> result = deckService.publicDecksContainingCard(" Sol Ring ", 0, 10);

        assertTrue(result.isEmpty());
        verify(deckRepository, never()).findByDeckIdIn(any());
    }
}
