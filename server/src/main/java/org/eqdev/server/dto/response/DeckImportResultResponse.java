package org.eqdev.server.dto.response;

import java.util.List;

public record DeckImportResultResponse(
    DeckResponse deck,
    int importedCount,
    List<String> unmatchedLines
) {}
