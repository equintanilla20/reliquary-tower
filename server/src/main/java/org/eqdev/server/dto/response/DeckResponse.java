package org.eqdev.server.dto.response;

import java.util.Collections;
import java.util.List;

import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckFormat;

public record DeckResponse(
    Long deckId,
    String deckName,
    DeckFormat format,
    String username,
    String createdAt,
    String updatedAt,
    String notes,
    List<DeckCardResponse> cards
) {
    public static DeckResponse from(Deck deck) {
        List<DeckCardResponse> cardResponses = deck.getDeckCards() == null
            ? Collections.emptyList()
            : deck.getDeckCards().stream()
                .map(DeckCardResponse::from)
                .toList();

        return new DeckResponse(
            deck.getDeckId(),
            deck.getDeckName(),
            deck.getFormat() != null ? deck.getFormat() : DeckFormat.CASUAL,
            deck.getUser() != null ? deck.getUser().getUsername() : null,
            deck.getCreatedAt() != null ? deck.getCreatedAt().toString() : null,
            deck.getUpdatedAt() != null ? deck.getUpdatedAt().toString() : null,
            deck.getNotes(),
            cardResponses
        );
    }
}
