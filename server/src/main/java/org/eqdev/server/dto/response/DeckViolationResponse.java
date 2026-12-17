package org.eqdev.server.dto.response;

import org.eqdev.server.model.DeckZone;

public record DeckViolationResponse(
    ViolationCode code,
    String message,
    Long cardId,
    String cardName,
    DeckZone zone
) {
    public static DeckViolationResponse deckLevel(ViolationCode code, String message, DeckZone zone) {
        return new DeckViolationResponse(code, message, null, null, zone);
    }

    public static DeckViolationResponse cardLevel(
        ViolationCode code,
        String message,
        Long cardId,
        String cardName,
        DeckZone zone
    ) {
        return new DeckViolationResponse(code, message, cardId, cardName, zone);
    }
}
