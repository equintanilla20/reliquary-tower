package org.eqdev.server.dto.response;

import java.util.List;

public record DeckOwnershipSummaryResponse(
    int totalNeeded,
    int totalOwned,
    int totalMissing,
    double completionPercent,
    List<DeckCardOwnershipResponse> cards
) {}
