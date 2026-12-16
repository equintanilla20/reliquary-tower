package org.eqdev.server.controller;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.DeckCardResponse;
import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.security.JwtService;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckService;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.BatchMapping;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Controller;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.extern.slf4j.Slf4j;

@Controller
@Validated
@Slf4j
public class DeckGraphQLController {
    private final DeckService deckService;
    private final CardService cardService;

    public DeckGraphQLController(DeckService deckService, CardService cardService) {
        this.deckService = deckService;
        this.cardService = cardService;
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<DeckResponse> allDecks() {
        log.info("GraphQL Query received: allDecks");
        return deckService.allDecks();
    }

    @QueryMapping
    @PreAuthorize("isAuthenticated()")
    public List<DeckResponse> myDecks(@AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Query received: myDecks for user ID: {}", userId);
        return deckService.allDecksForUserId(userId);
    }

    @QueryMapping
    public DeckResponse deckById(@Argument Long deckId) {
        log.info("GraphQL Query received: deckById for deck ID: {}", deckId);
        return deckService.getDeckById(deckId);
    }

    @QueryMapping
    public List<DeckResponse> allDecksForUser(@Argument @NotBlank String username) {
        log.info("GraphQL Query received: allDecksForUser for username: {}", username);
        return deckService.allDecksForUser(username);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse createDeck(
        @Argument @NotBlank @Size(max = 100) String deckName,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: createDeck for deck name: {} by user ID: {}", deckName, userId);
        return deckService.createDeck(deckName, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse updateDeck(
        @Argument Long deckId,
        @Argument @NotBlank @Size(max = 100) String deckName,
        @Argument @Size(max = 2000) String notes,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: updateDeck for deck ID: {}, new name: {}", deckId, deckName);
        return deckService.updateDeck(deckId, deckName, userId, notes);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public boolean deleteDeck(@Argument Long deckId, @AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: deleteDeck for deck ID: {}", deckId);
        return deckService.deleteDeck(deckId, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse addCardToDeck(
        @Argument Long deckId,
        @Argument Long cardId,
        @Argument @Min(1) @Max(999) int quantity,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: addCardToDeck for deck ID: {}, card ID: {}, quantity: {}", deckId, cardId, quantity);
        return deckService.addCardToDeck(deckId, cardId, quantity, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse removeCardFromDeck(
        @Argument Long deckId,
        @Argument Long cardId,
        @Argument @Min(1) @Max(999) int quantity,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: removeCardFromDeck for deck ID: {}, card ID: {}, quantity: {}", deckId, cardId, quantity);
        return deckService.removeCardFromDeck(deckId, cardId, quantity, userId);
    }

    @BatchMapping(typeName = "DeckCard", field = "card")
    public Map<DeckCardResponse, CardResponse> card(List<DeckCardResponse> deckCards) {
        Set<Long> cardIds = deckCards.stream()
            .map(DeckCardResponse::cardId)
            .collect(Collectors.toSet());
        Map<Long, CardResponse> cardsById = cardService.getCardsByIds(cardIds);
        Map<DeckCardResponse, CardResponse> result = new LinkedHashMap<>();
        for (DeckCardResponse deckCard : deckCards) {
            CardResponse card = cardsById.get(deckCard.cardId());
            if (card != null) {
                result.put(deckCard, card);
            }
        }
        return result;
    }
}
