package org.eqdev.server.dto.response;

import java.util.List;
import java.util.UUID;

import org.eqdev.server.model.Card;

public record CardResponse(
    Long cardId,
    UUID scryfallId,
    String cardName,
    String flavorName,
    String collectorNumber,
    String cardRarity,
    String cardType,
    String manaCost,
    Double cmc,
    String cardColors,
    String cardColorIdentity,
    String cardSet,
    String cardSetName,
    String cardKeywords,
    String cardText,
    List<LegalityEntryResponse> legalities,
    String artist,
    String imageUriSmall,
    String imageUriNormal,
    String imageUriLarge,
    String imageUriPng,
    String artCropUri,
    String borderCropUri
) {
    public CardResponse(
        Long cardId,
        UUID scryfallId,
        String cardName,
        String cardRarity,
        String cardType,
        Double cmc,
        String cardColors,
        String cardColorIdentity,
        String cardSet,
        String cardSetName,
        String cardKeywords,
        String cardText,
        List<LegalityEntryResponse> legalities,
        String artist,
        String imageUriSmall,
        String imageUriNormal,
        String imageUriLarge,
        String imageUriPng,
        String artCropUri,
        String borderCropUri
    ) {
        this(
            cardId,
            scryfallId,
            cardName,
            null,
            null,
            cardRarity,
            cardType,
            null,
            cmc,
            cardColors,
            cardColorIdentity,
            cardSet,
            cardSetName,
            cardKeywords,
            cardText,
            legalities,
            artist,
            imageUriSmall,
            imageUriNormal,
            imageUriLarge,
            imageUriPng,
            artCropUri,
            borderCropUri
        );
    }

    public static CardResponse from(Card card) {
        List<LegalityEntryResponse> legalityEntries = card.getLegalities().stream()
            .map(entry -> new LegalityEntryResponse(entry.format(), entry.status()))
            .toList();

        return new CardResponse(
            card.getCardId(),
            card.getScryfallId(),
            card.getCardName(),
            card.getFlavorName(),
            card.getCollectorNumber(),
            card.getCardRarity(),
            card.getCardType(),
            card.getManaCost(),
            card.getCmc(),
            card.getCardColors(),
            card.getCardColorIdentity(),
            card.getCardSet(),
            card.getCardSetName(),
            card.getCardKeywords(),
            card.getCardText(),
            legalityEntries,
            card.getArtist(),
            card.getImageUriSmall(),
            card.getImageUriNormal(),
            card.getImageUriLarge(),
            card.getImageUriPng(),
            card.getArtCropUri(),
            card.getBorderCropUri()
        );
    }
}
