package org.eqdev.server.service;

import java.util.Optional;

import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.UserInventory;
import org.eqdev.server.model.UserInventoryId;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.springframework.stereotype.Service;

import jakarta.transaction.Transactional;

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
    
    @Transactional
    public UserInventory addCardToInventory(Long userId, Long cardId, Integer quantity) {
        return addCardToInventory(userId, cardId, quantity, false);
    }

    @Transactional
    public UserInventory addCardToInventory(Long userId, Long cardId, Integer quantity, boolean isFoil) {
        Optional<Card> card = cardRepository.findCardByCardId(cardId);
        Optional<AppUser> user = userRepository.findById(userId);
        UserInventoryId id = new UserInventoryId(userId, cardId, isFoil);
        return inventoryRepository.findById(id)
                .map(existing -> {
                    existing.setQuantity(existing.getQuantity() + quantity);
                    return inventoryRepository.save(existing);
                })
                .orElseGet(() -> {
                    UserInventory newEntry = new UserInventory(user.get(), card.get(), quantity, isFoil);
                    return inventoryRepository.save(newEntry);
                });
    }
}
