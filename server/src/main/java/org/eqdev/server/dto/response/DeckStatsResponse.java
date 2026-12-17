package org.eqdev.server.dto.response;

import java.util.List;

public record DeckStatsResponse(
    int mainboardCount,
    int sideboardCount,
    int commanderCount,
    int maybeboardCount,
    double averageCmc,
    List<ManaCurveBucketResponse> manaCurve,
    List<ColorCountResponse> colorDistribution,
    List<TypeCountResponse> typeBreakdown
) {}
