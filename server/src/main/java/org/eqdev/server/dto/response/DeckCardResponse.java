package org.eqdev.server.dto.response;

import org.eqdev.server.model.DeckCard;

public record DeckCardResponse(
    Long cardId,
    Integer quantity
) {
    public static DeckCardResponse from(DeckCard deckCard) {
        Long cardId = deckCard.getId() != null
            ? deckCard.getId().getCardId()
            : (deckCard.getCard() != null ? deckCard.getCard().getCardId() : null);
        return new DeckCardResponse(cardId, deckCard.getQuantity());
    }
}
