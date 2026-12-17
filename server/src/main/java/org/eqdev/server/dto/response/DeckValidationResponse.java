package org.eqdev.server.dto.response;

import java.util.List;

import org.eqdev.server.model.DeckFormat;

public record DeckValidationResponse(
    boolean valid,
    DeckFormat format,
    int mainboardCount,
    int sideboardCount,
    int commanderCount,
    int maybeboardCount,
    List<DeckViolationResponse> violations
) {}
