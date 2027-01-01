package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.response.BulkInventoryResultResponse;
import org.eqdev.server.dto.response.DeckCardOwnershipResponse;
import org.eqdev.server.dto.response.DeckOwnershipSummaryResponse;
import org.eqdev.server.dto.response.UserInventoryResponse;
import org.eqdev.server.exception.CardNotFoundException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.DeckToInventoryMode;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.model.UserInventory;
import org.eqdev.server.model.UserInventoryId;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserInventoryServiceTest {

    @Mock
    private CardRepository cardRepository;

    @Mock
    private AppUserRepository userRepository;

    @Mock
    private UserInventoryRepository inventoryRepository;

    @Mock
    private DeckAnalyticsService deckAnalyticsService;

    @InjectMocks
    private UserInventoryService inventoryService;

    private AppUser testUser;
    private Card testCard;
    private UserInventoryId inventoryId;

    @BeforeEach
    void setUp() {
        testUser = new AppUser();
        testUser.setId(1L);

        testCard = new Card();
        testCard.setCardId(100L);
        testCard.setCardName("Black Lotus");

        inventoryId = new UserInventoryId(1L, 100L, false);

        lenient().when(userRepository.findById(1L)).thenReturn(Optional.of(testUser));
        lenient().when(cardRepository.findCardByCardId(100L)).thenReturn(Optional.of(testCard));
    }

    @Test
    void getUserInventory_ShouldReturnFlattenedResponses() {
        UserInventory nonFoil = new UserInventory(testUser, testCard, 2, false);
        UserInventory foil = new UserInventory(testUser, testCard, 1, true);
        when(inventoryRepository.findByIdUserId(1L)).thenReturn(List.of(nonFoil, foil));

        List<UserInventoryResponse> results = inventoryService.getUserInventory(1L);

        assertEquals(2, results.size());
        assertEquals(new UserInventoryResponse(1L, 100L, 2, false), results.get(0));
        assertEquals(new UserInventoryResponse(1L, 100L, 1, true), results.get(1));
    }

    @Test
    void addCardToInventory_ExistingRecord_ShouldIncrementQuantity() {
        UserInventory existingInventory = new UserInventory(testUser, testCard, 2);

        when(inventoryRepository.findById(inventoryId)).thenReturn(Optional.of(existingInventory));
        when(inventoryRepository.save(any(UserInventory.class))).thenAnswer(i -> i.getArguments()[0]);

        UserInventoryResponse result = inventoryService.addCardToInventory(testUser.getId(), 100L, 3);

        assertEquals(5, result.quantity(), "Quantity should be 2 + 3 = 5");
        assertFalse(result.isFoil());
        verify(inventoryRepository, times(1)).save(existingInventory);
    }

    @Test
    void addCardToInventory_NewRecord_ShouldCreateEntry() {
        when(inventoryRepository.findById(inventoryId)).thenReturn(Optional.empty());
        when(inventoryRepository.save(any(UserInventory.class))).thenAnswer(i -> i.getArguments()[0]);

        UserInventoryResponse result = inventoryService.addCardToInventory(testUser.getId(), 100L, 1);

        assertNotNull(result);
        assertEquals(1L, result.userId());
        assertEquals(100L, result.cardId());
        assertEquals(1, result.quantity());
        assertFalse(result.isFoil());
        verify(inventoryRepository, times(1)).save(any(UserInventory.class));
    }

    @Test
    void addCardToInventory_FoilCopy_ShouldUseDistinctKeyFromNonFoil() {
        UserInventoryId foilId = new UserInventoryId(1L, 100L, true);
        when(inventoryRepository.findById(foilId)).thenReturn(Optional.empty());
        when(inventoryRepository.save(any(UserInventory.class))).thenAnswer(i -> i.getArguments()[0]);

        UserInventoryResponse result = inventoryService.addCardToInventory(testUser.getId(), 100L, 2, true);

        assertNotNull(result);
        assertTrue(result.isFoil());
        assertEquals(2, result.quantity());
        verify(inventoryRepository, times(1)).findById(foilId);
    }

    @Test
    void addCardToInventory_ExistingFoilRecord_ShouldIncrementFoilQuantity() {
        UserInventoryId foilId = new UserInventoryId(1L, 100L, true);
        UserInventory existingFoil = new UserInventory(testUser, testCard, 1, true);
        when(inventoryRepository.findById(foilId)).thenReturn(Optional.of(existingFoil));
        when(inventoryRepository.save(any(UserInventory.class))).thenAnswer(i -> i.getArguments()[0]);

        UserInventoryResponse result = inventoryService.addCardToInventory(testUser.getId(), 100L, 2, true);

        assertEquals(3, result.quantity());
        assertTrue(result.isFoil());
        verify(inventoryRepository, times(1)).save(existingFoil);
    }

    @Test
    void updateInventoryQuantity_PositiveQuantity_ShouldUpdateExisting() {
        UserInventory existing = new UserInventory(testUser, testCard, 2, false);
        when(inventoryRepository.findById(inventoryId)).thenReturn(Optional.of(existing));
        when(inventoryRepository.save(any(UserInventory.class))).thenAnswer(i -> i.getArguments()[0]);

        Optional<UserInventoryResponse> result = inventoryService.updateInventoryQuantity(1L, 100L, 7, false);

        assertTrue(result.isPresent());
        assertEquals(7, result.get().quantity());
    }

    @Test
    void updateInventoryQuantity_ZeroOrNegative_ShouldDeleteAndReturnEmpty() {
        UserInventory existing = new UserInventory(testUser, testCard, 2, false);
        when(inventoryRepository.findById(inventoryId)).thenReturn(Optional.of(existing));

        Optional<UserInventoryResponse> result = inventoryService.updateInventoryQuantity(1L, 100L, 0, false);

        assertTrue(result.isEmpty());
        verify(inventoryRepository, times(1)).delete(existing);
        verify(inventoryRepository, never()).save(any());
    }

    @Test
    void removeCardFromInventory_PartialQuantity_ShouldDecrement() {
        UserInventory existing = new UserInventory(testUser, testCard, 4, true);
        UserInventoryId foilId = new UserInventoryId(1L, 100L, true);
        when(inventoryRepository.findById(foilId)).thenReturn(Optional.of(existing));
        when(inventoryRepository.save(any(UserInventory.class))).thenAnswer(i -> i.getArguments()[0]);

        boolean removed = inventoryService.removeCardFromInventory(1L, 100L, 1, true);

        assertTrue(removed);
        assertEquals(3, existing.getQuantity());
        verify(inventoryRepository, times(1)).save(existing);
        verify(inventoryRepository, never()).delete(any());
    }

    @Test
    void removeCardFromInventory_NullOrFullQuantity_ShouldDeleteEntry() {
        UserInventory existing = new UserInventory(testUser, testCard, 2, false);
        when(inventoryRepository.findById(inventoryId)).thenReturn(Optional.of(existing));

        boolean removed = inventoryService.removeCardFromInventory(1L, 100L, null, false);

        assertTrue(removed);
        verify(inventoryRepository, times(1)).delete(existing);
    }

    @Test
    void removeCardFromInventory_NotFound_ShouldReturnFalse() {
        when(inventoryRepository.findById(inventoryId)).thenReturn(Optional.empty());

        boolean removed = inventoryService.removeCardFromInventory(1L, 100L, 1, false);

        assertFalse(removed);
        verify(inventoryRepository, never()).delete(any());
    }

    @Test
    void addCardToInventory_MissingUser_ShouldThrowUserNotFoundException() {
        when(userRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(UserNotFoundException.class, () -> {
            inventoryService.addCardToInventory(999L, 100L, 1, false);
        });
    }

    @Test
    void addCardToInventory_MissingCard_ShouldThrowCardNotFoundException() {
        when(cardRepository.findCardByCardId(999L)).thenReturn(Optional.empty());

        assertThrows(CardNotFoundException.class, () -> {
            inventoryService.addCardToInventory(1L, 999L, 1, false);
        });
    }

    @Test
    void updateInventoryQuantity_NewEntryWithMissingCard_ShouldThrowCardNotFoundException() {
        UserInventoryId missingCardId = new UserInventoryId(1L, 999L, false);
        when(inventoryRepository.findById(missingCardId)).thenReturn(Optional.empty());
        when(cardRepository.findCardByCardId(999L)).thenReturn(Optional.empty());

        assertThrows(CardNotFoundException.class, () -> {
            inventoryService.updateInventoryQuantity(1L, 999L, 2, false);
        });
    }

    @Test
    void addDeckCardsToInventory_MissingOnly_ShouldAddOnlyMissingCopies() {
        Card plains = new Card();
        plains.setCardId(101L);
        plains.setCardName("Plains");

        DeckOwnershipSummaryResponse ownership = new DeckOwnershipSummaryResponse(
            11, 6, 5, 54.55,
            List.of(
                new DeckCardOwnershipResponse(100L, "Black Lotus", DeckZone.MAINBOARD, 1, 1, 1, 0),
                new DeckCardOwnershipResponse(101L, "Plains", DeckZone.MAINBOARD, 10, 5, 5, 5)
            )
        );
        UserInventory existingPlains = new UserInventory(testUser, plains, 5, false);

        when(deckAnalyticsService.getDeckOwnership(42L, 1L, false)).thenReturn(ownership);
        when(cardRepository.findAllById(any())).thenReturn(List.of(plains));
        when(inventoryRepository.findAllById(any())).thenReturn(List.of(existingPlains));

        BulkInventoryResultResponse result = inventoryService.addDeckCardsToInventory(
            1L, 42L, DeckToInventoryMode.MISSING_ONLY, false
        );

        assertEquals(5, result.addedCopies());
        assertEquals(1, result.updatedEntries());
        assertEquals(10, existingPlains.getQuantity());
        verify(inventoryRepository).saveAll(any());
    }

    @Test
    void addDeckCardsToInventory_AllCards_ShouldAddEveryPlayableCopy() {
        Card plains = new Card();
        plains.setCardId(101L);
        plains.setCardName("Plains");

        DeckOwnershipSummaryResponse ownership = new DeckOwnershipSummaryResponse(
            11, 6, 5, 54.55,
            List.of(
                new DeckCardOwnershipResponse(100L, "Black Lotus", DeckZone.MAINBOARD, 1, 1, 1, 0),
                new DeckCardOwnershipResponse(101L, "Plains", DeckZone.MAINBOARD, 10, 5, 5, 5)
            )
        );
        UserInventory existingLotus = new UserInventory(testUser, testCard, 1, false);

        when(deckAnalyticsService.getDeckOwnership(42L, 1L, false)).thenReturn(ownership);
        when(cardRepository.findAllById(any())).thenReturn(List.of(testCard, plains));
        when(inventoryRepository.findAllById(any())).thenReturn(List.of(existingLotus));

        BulkInventoryResultResponse result = inventoryService.addDeckCardsToInventory(
            1L, 42L, DeckToInventoryMode.ALL_CARDS, false
        );

        assertEquals(11, result.addedCopies());
        assertEquals(2, result.updatedEntries());
        assertEquals(2, existingLotus.getQuantity());
        verify(inventoryRepository).saveAll(any());
    }

    @Test
    void addDeckCardsToInventory_AlreadyFullyOwnedInMissingOnlyMode_ShouldNoOp() {
        DeckOwnershipSummaryResponse ownership = new DeckOwnershipSummaryResponse(
            1, 1, 0, 100.0,
            List.of(new DeckCardOwnershipResponse(100L, "Black Lotus", DeckZone.MAINBOARD, 1, 1, 1, 0))
        );
        when(deckAnalyticsService.getDeckOwnership(42L, 1L, false)).thenReturn(ownership);

        BulkInventoryResultResponse result = inventoryService.addDeckCardsToInventory(
            1L, 42L, DeckToInventoryMode.MISSING_ONLY, false
        );

        assertEquals(0, result.addedCopies());
        assertEquals(0, result.updatedEntries());
        verify(inventoryRepository, never()).saveAll(any());
    }
}
