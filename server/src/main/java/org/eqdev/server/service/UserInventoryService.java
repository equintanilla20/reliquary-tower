package org.eqdev.server.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.BulkInventoryResultResponse;
import org.eqdev.server.dto.response.DeckCardOwnershipResponse;
import org.eqdev.server.dto.response.DeckOwnershipSummaryResponse;
import org.eqdev.server.dto.response.UserInventoryResponse;
import org.eqdev.server.exception.CardNotFoundException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.DeckToInventoryMode;
import org.eqdev.server.model.UserInventory;
import org.eqdev.server.model.UserInventoryId;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
@Transactional
public class UserInventoryService {
    private final AppUserRepository userRepository;
    private final CardRepository cardRepository;
    private final UserInventoryRepository inventoryRepository;
    private final DeckAnalyticsService deckAnalyticsService;

    public UserInventoryService(
        AppUserRepository userRepository,
        CardRepository cardRepository,
        UserInventoryRepository inventoryRepository,
        DeckAnalyticsService deckAnalyticsService
    ) {
        this.userRepository = userRepository;
        this.cardRepository = cardRepository;
        this.inventoryRepository = inventoryRepository;
        this.deckAnalyticsService = deckAnalyticsService;
    }

    @Transactional(readOnly = true)
    public List<UserInventoryResponse> getUserInventory(Long userId) {
        return inventoryRepository.findByIdUserId(userId).stream()
            .map(UserInventoryResponse::from)
            .toList();
    }

    public UserInventoryResponse addCardToInventory(Long userId, Long cardId, Integer quantity) {
        return addCardToInventory(userId, cardId, quantity, false);
    }

    public UserInventoryResponse addCardToInventory(Long userId, Long cardId, Integer quantity, boolean isFoil) {
        AppUser user = userRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));
        Card card = cardRepository.findCardByCardId(cardId)
            .orElseThrow(() -> new CardNotFoundException("Card with ID " + cardId + " not found"));

        UserInventoryId id = new UserInventoryId(userId, cardId, isFoil);
        UserInventory saved = inventoryRepository.findById(id)
            .map(existing -> {
                existing.setQuantity(existing.getQuantity() + quantity);
                return inventoryRepository.save(existing);
            })
            .orElseGet(() -> {
                UserInventory newEntry = new UserInventory(user, card, quantity, isFoil);
                return inventoryRepository.save(newEntry);
            });
        return UserInventoryResponse.from(saved);
    }

    public Optional<UserInventoryResponse> updateInventoryQuantity(Long userId, Long cardId, Integer quantity, boolean isFoil) {
        UserInventoryId id = new UserInventoryId(userId, cardId, isFoil);
        if (quantity <= 0) {
            inventoryRepository.findById(id).ifPresent(inventoryRepository::delete);
            return Optional.empty();
        }
        UserInventory saved = inventoryRepository.findById(id)
            .map(existing -> {
                existing.setQuantity(quantity);
                return inventoryRepository.save(existing);
            })
            .orElseGet(() -> {
                AppUser user = userRepository.findById(userId)
                    .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));
                Card card = cardRepository.findCardByCardId(cardId)
                    .orElseThrow(() -> new CardNotFoundException("Card with ID " + cardId + " not found"));
                return inventoryRepository.save(new UserInventory(user, card, quantity, isFoil));
            });
        return Optional.of(UserInventoryResponse.from(saved));
    }

    public boolean removeCardFromInventory(Long userId, Long cardId, Integer quantity, boolean isFoil) {
        UserInventoryId id = new UserInventoryId(userId, cardId, isFoil);
        Optional<UserInventory> existingOpt = inventoryRepository.findById(id);
        if (existingOpt.isEmpty()) {
            return false;
        }
        UserInventory existing = existingOpt.get();
        if (quantity == null || existing.getQuantity() - quantity <= 0) {
            inventoryRepository.delete(existing);
        } else {
            existing.setQuantity(existing.getQuantity() - quantity);
            inventoryRepository.save(existing);
        }
        return true;
    }

    public BulkInventoryResultResponse addDeckCardsToInventory(
        Long userId,
        Long deckId,
        DeckToInventoryMode mode,
        boolean isAdmin
    ) {
        DeckToInventoryMode effectiveMode = mode != null ? mode : DeckToInventoryMode.MISSING_ONLY;
        DeckOwnershipSummaryResponse ownership = deckAnalyticsService.getDeckOwnership(deckId, userId, isAdmin);

        Map<Long, Integer> copiesByCardId = new LinkedHashMap<>();
        for (DeckCardOwnershipResponse row : ownership.cards()) {
            if (row.cardId() == null) {
                continue;
            }
            int toAdd = effectiveMode == DeckToInventoryMode.ALL_CARDS ? row.needed() : row.missing();
            if (toAdd > 0) {
                copiesByCardId.merge(row.cardId(), toAdd, Integer::sum);
            }
        }

        if (copiesByCardId.isEmpty()) {
            return new BulkInventoryResultResponse(0, 0);
        }

        AppUser user = userRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));

        Map<Long, Card> cardsById = cardRepository.findAllById(copiesByCardId.keySet()).stream()
            .collect(Collectors.toMap(Card::getCardId, Function.identity(), (a, b) -> a));

        List<UserInventoryId> lookupIds = copiesByCardId.keySet().stream()
            .map(cardId -> new UserInventoryId(userId, cardId, false))
            .toList();
        Map<Long, UserInventory> existingByCardId = inventoryRepository.findAllById(lookupIds).stream()
            .collect(Collectors.toMap(item -> item.getId().getCardId(), Function.identity(), (a, b) -> a));

        List<UserInventory> toSave = new ArrayList<>(copiesByCardId.size());
        int addedCopies = 0;

        for (Map.Entry<Long, Integer> entry : copiesByCardId.entrySet()) {
            Long cardId = entry.getKey();
            int qtyToAdd = entry.getValue();
            Card card = cardsById.get(cardId);
            if (card == null) {
                throw new CardNotFoundException("Card with ID " + cardId + " not found");
            }

            UserInventory existing = existingByCardId.get(cardId);
            if (existing != null) {
                existing.setQuantity(existing.getQuantity() + qtyToAdd);
                toSave.add(existing);
            } else {
                toSave.add(new UserInventory(user, card, qtyToAdd, false));
            }
            addedCopies += qtyToAdd;
        }

        inventoryRepository.saveAll(toSave);
        log.info(
            "Added deck cards to inventory: userId={}, deckId={}, mode={}, addedCopies={}, updatedEntries={}",
            userId, deckId, effectiveMode, addedCopies, toSave.size()
        );
        return new BulkInventoryResultResponse(addedCopies, toSave.size());
    }
}
