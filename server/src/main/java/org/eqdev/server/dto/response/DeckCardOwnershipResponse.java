package org.eqdev.server.dto.response;

import org.eqdev.server.model.DeckZone;

public record DeckCardOwnershipResponse(
    Long cardId,
    String cardName,
    DeckZone zone,
    int needed,
    int ownedAnyPrinting,
    int ownedExactPrinting,
    int missing
) {}
