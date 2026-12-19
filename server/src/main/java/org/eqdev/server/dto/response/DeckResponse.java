package org.eqdev.server.dto.response;

import java.util.Collections;
import java.util.List;

import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckVisibility;

public record DeckResponse(
    Long deckId,
    String deckName,
    DeckFormat format,
    DeckVisibility visibility,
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
            deck.getVisibility() != null ? deck.getVisibility() : DeckVisibility.PUBLIC,
            deck.getUser() != null ? deck.getUser().getUsername() : null,
            deck.getCreatedAt() != null ? deck.getCreatedAt().toString() : null,
            deck.getUpdatedAt() != null ? deck.getUpdatedAt().toString() : null,
            deck.getNotes(),
            cardResponses
        );
    }
}
