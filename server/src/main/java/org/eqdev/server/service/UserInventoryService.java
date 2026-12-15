package org.eqdev.server.service;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.response.UserInventoryResponse;
import org.eqdev.server.exception.CardNotFoundException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.UserInventory;
import org.eqdev.server.model.UserInventoryId;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class UserInventoryService {
    private final AppUserRepository userRepository;
    private final CardRepository cardRepository;
    private final UserInventoryRepository inventoryRepository;

    public UserInventoryService(
        AppUserRepository userRepository,
        CardRepository cardRepository,
        UserInventoryRepository inventoryRepository
    ) {
        this.userRepository = userRepository;
        this.cardRepository = cardRepository;
        this.inventoryRepository = inventoryRepository;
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
}
