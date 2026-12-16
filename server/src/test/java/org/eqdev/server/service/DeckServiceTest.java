package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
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
    }
}
