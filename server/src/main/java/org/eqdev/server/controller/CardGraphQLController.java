package org.eqdev.server.controller;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.CardFilter;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.service.CardService;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.stereotype.Controller;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.extern.slf4j.Slf4j;

@Controller
@Validated
@Slf4j
public class CardGraphQLController {
    private final CardService cardService;

    public CardGraphQLController(CardService cardService) {
        this.cardService = cardService;
    }

    @QueryMapping
    public List<CardResponse> allCards(
        @Argument @Min(0) int page,
        @Argument @Min(1) @Max(100) int size
    ) {
        log.debug("GraphQL Query received: allCards with page: {} and size: {}", page, size);
        return cardService.allCards(page, size);
    }

    @QueryMapping
    public List<CardResponse> searchCards(
        @Argument @Valid CardFilter filter,
        @Argument @Min(0) int page,
        @Argument @Min(1) @Max(100) int size
    ) {
        log.debug("GraphQL Query received: searchCards with filter: {}, page: {}, size: {}", filter, page, size);
        return cardService.searchCardsAdvanced(filter, page, size);
    }

    @QueryMapping
    public List<CardResponse> searchCardsByName(
        @Argument @NotBlank String cardName,
        @Argument @Min(0) Integer page,
        @Argument @Min(1) @Max(100) Integer size
    ) {
        int pageNum = page != null ? page : 0;
        int pageSize = size != null ? size : 20;
        log.debug("GraphQL Query received: searchCardsByName for cardName: {}, page: {}, size: {}", cardName, pageNum, pageSize);
        return cardService.searchCardsByName(cardName, pageNum, pageSize);
    }

    @QueryMapping
    public List<CardResponse> searchAvatarCards(
        @Argument @NotBlank String query,
        @Argument @Min(0) Integer page,
        @Argument @Min(1) @Max(100) Integer size
    ) {
        int pageNum = page != null ? page : 0;
        int pageSize = size != null ? size : 24;
        log.debug("GraphQL Query received: searchAvatarCards for query: {}, page: {}, size: {}", query, pageNum, pageSize);
        return cardService.searchAvatarCards(query, pageNum, pageSize);
    }

    @QueryMapping
    public Optional<CardResponse> cardByCardId(@Argument Long cardId) {
        log.debug("GraphQL Query received: cardByCardId for card ID: {}", cardId);
        return cardService.getCardById(cardId);
    }

    @QueryMapping
    public List<CardResponse> cardPrintings(@Argument @NotBlank String cardName) {
        log.debug("GraphQL Query received: cardPrintings for cardName: {}", cardName);
        return cardService.getCardPrintings(cardName);
    }

    @QueryMapping
    public List<CardResponse> cardsByRarity(@Argument @NotBlank String rarity) {
        log.debug("GraphQL Query received: cardsByRarity for rarity: {}", rarity);
        return cardService.searchCardsByRarity(rarity);
    }

    @QueryMapping
    public List<CardResponse> cardsByType(@Argument @NotBlank String type) {
        log.debug("GraphQL Query received: cardsByType for type: {}", type);
        return cardService.searchCardsByType(type);
    }

    @QueryMapping
    public List<CardResponse> cardsByColor(@Argument @NotBlank String color) {
        log.debug("GraphQL Query received: cardsByColor for color: {}", color);
        return cardService.searchCardsByColor(color);
    }

    @QueryMapping
    public List<CardResponse> cardsByColorIdentity(@Argument @NotBlank String colorIdentity) {
        log.debug("GraphQL Query received: cardsByColorIdentity for color identity: {}", colorIdentity);
        return cardService.searchCardsByColorIdentity(colorIdentity);
    }

    @QueryMapping
    public List<CardResponse> cardsBySet(@Argument @NotBlank String set) {
        log.debug("GraphQL Query received: cardsBySet for set: {}", set);
        return cardService.searchCardsBySet(set);
    }

    @QueryMapping
    public List<CardResponse> cardsBySetName(@Argument @NotBlank String setName) {
        log.debug("GraphQL Query received: cardsBySetName for set name: {}", setName);
        return cardService.searchCardsBySetName(setName);
    }
}
