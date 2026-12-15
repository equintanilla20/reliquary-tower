package org.eqdev.server.dto;

import java.util.List;

import jakarta.validation.constraints.DecimalMin;

public record CardFilter(
    String cardName,
    String cardRarity,
    String cardType,
    @DecimalMin(value = "0.0", message = "CMC must be non-negative")
    Double cmc,
    List<String> cardColors,
    String cardSet,
    List<String> cardKeywords,
    String format,
    String status
) {}
