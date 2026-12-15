package org.eqdev.server.controller;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.UserInventoryResponse;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.UserInventoryService;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.BatchMapping;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.stereotype.Controller;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.extern.slf4j.Slf4j;

@Controller
@Validated
@Slf4j
public class UserInventoryGraphQLController {
    private final UserInventoryService userInventoryService;
    private final CardService cardService;

    public UserInventoryGraphQLController(UserInventoryService userInventoryService, CardService cardService) {
        this.userInventoryService = userInventoryService;
        this.cardService = cardService;
    }

    @QueryMapping
    public List<UserInventoryResponse> userInventory(@Argument Long userId) {
        log.info("GraphQL Query received: userInventory for user ID: {}", userId);
        return userInventoryService.getUserInventory(userId);
    }

    @MutationMapping
    public UserInventoryResponse addCardToInventory(
        @Argument Long userId,
        @Argument Long cardId,
        @Argument @Min(1) @Max(999) Integer quantity,
        @Argument Boolean isFoil
    ) {
        boolean foil = Boolean.TRUE.equals(isFoil);
        log.info("GraphQL Mutation received: addCardToInventory for user ID: {}, card ID: {}, quantity: {}, isFoil: {}",
            userId, cardId, quantity, foil);
        return userInventoryService.addCardToInventory(userId, cardId, quantity, foil);
    }

    @MutationMapping
    public Optional<UserInventoryResponse> updateInventoryQuantity(
        @Argument Long userId,
        @Argument Long cardId,
        @Argument @Min(0) @Max(999) Integer quantity,
        @Argument Boolean isFoil
    ) {
        boolean foil = Boolean.TRUE.equals(isFoil);
        log.info("GraphQL Mutation received: updateInventoryQuantity for user ID: {}, card ID: {}, quantity: {}, isFoil: {}",
            userId, cardId, quantity, foil);
        return userInventoryService.updateInventoryQuantity(userId, cardId, quantity, foil);
    }

    @MutationMapping
    public boolean removeCardFromInventory(
        @Argument Long userId,
        @Argument Long cardId,
        @Argument @Min(1) @Max(999) Integer quantity,
        @Argument Boolean isFoil
    ) {
        boolean foil = Boolean.TRUE.equals(isFoil);
        log.info("GraphQL Mutation received: removeCardFromInventory for user ID: {}, card ID: {}, quantity: {}, isFoil: {}",
            userId, cardId, quantity, foil);
        return userInventoryService.removeCardFromInventory(userId, cardId, quantity, foil);
    }

    @BatchMapping(typeName = "UserInventory", field = "card")
    public Map<UserInventoryResponse, CardResponse> card(List<UserInventoryResponse> items) {
        Set<Long> cardIds = items.stream()
            .map(UserInventoryResponse::cardId)
            .collect(Collectors.toSet());
        Map<Long, CardResponse> cardsById = cardService.getCardsByIds(cardIds);
        Map<UserInventoryResponse, CardResponse> result = new LinkedHashMap<>();
        for (UserInventoryResponse item : items) {
            CardResponse card = cardsById.get(item.cardId());
            if (card != null) {
                result.put(item, card);
            }
        }
        return result;
    }
}
