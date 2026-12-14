package org.eqdev.server.dto.response;

import org.eqdev.server.model.UserInventory;

public record UserInventoryResponse(
    Long userId,
    Long cardId,
    Integer quantity,
    boolean isFoil
) {
    public static UserInventoryResponse from(UserInventory inventory) {
        Long userId = inventory.getId() != null
            ? inventory.getId().getUserId()
            : (inventory.getUser() != null ? inventory.getUser().getId() : null);
        Long cardId = inventory.getId() != null
            ? inventory.getId().getCardId()
            : (inventory.getCard() != null ? inventory.getCard().getCardId() : null);
        return new UserInventoryResponse(
            userId,
            cardId,
            inventory.getQuantity(),
            inventory.isFoil()
        );
    }
}
