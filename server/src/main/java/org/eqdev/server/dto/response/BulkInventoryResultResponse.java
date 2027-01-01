package org.eqdev.server.dto.response;

public record BulkInventoryResultResponse(
    int addedCopies,
    int updatedEntries
) {}
