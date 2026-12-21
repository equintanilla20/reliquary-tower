package org.eqdev.server.controller;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.DeckCardResponse;
import org.eqdev.server.dto.response.DeckImportResultResponse;
import org.eqdev.server.dto.response.DeckOwnershipSummaryResponse;
import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.dto.response.DeckStatsResponse;
import org.eqdev.server.dto.response.DeckValidationResponse;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckVisibility;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.security.JwtService;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckAnalyticsService;
import org.eqdev.server.service.DeckImportExportService;
import org.eqdev.server.service.DeckService;
import org.eqdev.server.service.DeckValidationService;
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
    private final DeckValidationService deckValidationService;
    private final DeckAnalyticsService deckAnalyticsService;
    private final DeckImportExportService deckImportExportService;

    public DeckGraphQLController(
        DeckService deckService,
        CardService cardService,
        DeckValidationService deckValidationService,
        DeckAnalyticsService deckAnalyticsService,
        DeckImportExportService deckImportExportService
    ) {
        this.deckService = deckService;
        this.cardService = cardService;
        this.deckValidationService = deckValidationService;
        this.deckAnalyticsService = deckAnalyticsService;
        this.deckImportExportService = deckImportExportService;
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<DeckResponse> allDecks() {
        log.info("Admin action by user ID {}: allDecks", JwtService.extractUserIdOrNull(JwtService.currentJwtOrNull()));
        return deckService.allDecks();
    }

    @QueryMapping
    public List<DeckResponse> publicDecks(
        @Argument String query,
        @Argument DeckFormat format,
        @Argument @Min(0) Integer page,
        @Argument @Min(1) @Max(100) Integer size
    ) {
        int pageNum = page != null ? page : 0;
        int pageSize = size != null ? size : 20;
        log.debug("GraphQL Query received: publicDecks format={}, page={}, size={}", format, pageNum, pageSize);
        return deckService.publicDecks(query, format, pageNum, pageSize);
    }

    @QueryMapping
    public List<DeckResponse> publicDecksContainingCard(
        @Argument @NotBlank String cardName,
        @Argument @Min(0) Integer page,
        @Argument @Min(1) @Max(100) Integer size
    ) {
        int pageNum = page != null ? page : 0;
        int pageSize = size != null ? size : 10;
        log.debug("GraphQL Query received: publicDecksContainingCard page={}, size={}", pageNum, pageSize);
        return deckService.publicDecksContainingCard(cardName, pageNum, pageSize);
    }

    @QueryMapping
    @PreAuthorize("isAuthenticated()")
    public List<DeckResponse> myDecks(@AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Query received: myDecks for user ID: {}", userId);
        return deckService.allDecksForUserId(userId);
    }

    @QueryMapping
    public DeckResponse deckById(@Argument Long deckId) {
        Jwt jwt = JwtService.currentJwtOrNull();
        log.debug("GraphQL Query received: deckById for deck ID: {}", deckId);
        return deckService.getDeckById(deckId, JwtService.extractUserIdOrNull(jwt), JwtService.isAdmin(jwt));
    }

    @QueryMapping
    public DeckValidationResponse validateDeck(@Argument Long deckId) {
        Jwt jwt = JwtService.currentJwtOrNull();
        log.debug("GraphQL Query received: validateDeck for deck ID: {}", deckId);
        return deckValidationService.validateDeck(deckId, JwtService.extractUserIdOrNull(jwt), JwtService.isAdmin(jwt));
    }

    @QueryMapping
    @PreAuthorize("isAuthenticated()")
    public DeckOwnershipSummaryResponse deckOwnership(
        @Argument Long deckId,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Query received: deckOwnership for deck ID: {} by user ID: {}", deckId, userId);
        return deckAnalyticsService.getDeckOwnership(deckId, userId, JwtService.isAdmin(jwt));
    }

    @QueryMapping
    public DeckStatsResponse deckStats(@Argument Long deckId) {
        Jwt jwt = JwtService.currentJwtOrNull();
        log.debug("GraphQL Query received: deckStats for deck ID: {}", deckId);
        return deckAnalyticsService.getDeckStats(deckId, JwtService.extractUserIdOrNull(jwt), JwtService.isAdmin(jwt));
    }

    @QueryMapping
    public String exportDeckList(@Argument Long deckId) {
        Jwt jwt = JwtService.currentJwtOrNull();
        log.debug("GraphQL Query received: exportDeckList for deck ID: {}", deckId);
        return deckImportExportService.exportDeckList(deckId, JwtService.extractUserIdOrNull(jwt), JwtService.isAdmin(jwt));
    }

    @QueryMapping
    public List<DeckResponse> allDecksForUser(@Argument @NotBlank String username) {
        Jwt jwt = JwtService.currentJwtOrNull();
        log.debug("GraphQL Query received: allDecksForUser for username: {}", username);
        return deckService.allDecksForUser(username, JwtService.extractUserIdOrNull(jwt), JwtService.isAdmin(jwt));
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse createDeck(
        @Argument @NotBlank @Size(max = 100) String deckName,
        @Argument DeckFormat format,
        @Argument DeckVisibility visibility,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        DeckFormat effectiveFormat = format != null ? format : DeckFormat.CASUAL;
        DeckVisibility effectiveVisibility = visibility != null ? visibility : DeckVisibility.PUBLIC;
        log.debug("GraphQL Mutation received: createDeck with format: {}, visibility: {} by user ID: {}",
            effectiveFormat, effectiveVisibility, userId);
        return deckService.createDeck(deckName, userId, effectiveFormat, effectiveVisibility);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse updateDeck(
        @Argument Long deckId,
        @Argument @NotBlank @Size(max = 100) String deckName,
        @Argument DeckFormat format,
        @Argument @Size(max = 2000) String notes,
        @Argument DeckVisibility visibility,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Mutation received: updateDeck for deck ID: {}, format: {}, visibility: {} by user ID: {}",
            deckId, format, visibility, userId);
        return deckService.updateDeck(deckId, deckName, userId, format, notes, visibility);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public boolean deleteDeck(@Argument Long deckId, @AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Mutation received: deleteDeck for deck ID: {} by user ID: {}", deckId, userId);
        return deckService.deleteDeck(deckId, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse addCardToDeck(
        @Argument Long deckId,
        @Argument Long cardId,
        @Argument @Min(1) @Max(999) int quantity,
        @Argument DeckZone zone,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        DeckZone targetZone = zone != null ? zone : DeckZone.MAINBOARD;
        log.debug("GraphQL Mutation received: addCardToDeck for deck ID: {}, card ID: {}, quantity: {}, zone: {}",
            deckId, cardId, quantity, targetZone);
        return deckService.addCardToDeck(deckId, cardId, quantity, targetZone, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse removeCardFromDeck(
        @Argument Long deckId,
        @Argument Long cardId,
        @Argument @Min(1) @Max(999) int quantity,
        @Argument DeckZone zone,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        DeckZone targetZone = zone != null ? zone : DeckZone.MAINBOARD;
        log.debug("GraphQL Mutation received: removeCardFromDeck for deck ID: {}, card ID: {}, quantity: {}, zone: {}",
            deckId, cardId, quantity, targetZone);
        return deckService.removeCardFromDeck(deckId, cardId, quantity, targetZone, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse moveCardZone(
        @Argument Long deckId,
        @Argument Long cardId,
        @Argument DeckZone fromZone,
        @Argument DeckZone toZone,
        @Argument @Min(1) @Max(999) Integer quantity,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Mutation received: moveCardZone for deck ID: {}, card ID: {}, {} -> {}, quantity: {}",
            deckId, cardId, fromZone, toZone, quantity);
        return deckService.moveCardZone(deckId, cardId, fromZone, toZone, quantity, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckResponse changeDeckCardPrinting(
        @Argument Long deckId,
        @Argument Long oldCardId,
        @Argument Long newCardId,
        @Argument DeckZone zone,
        @Argument @Min(1) @Max(999) Integer quantity,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        DeckZone targetZone = zone != null ? zone : DeckZone.MAINBOARD;
        log.debug("GraphQL Mutation received: changeDeckCardPrinting for deck ID: {}, {} -> {}, zone: {}, quantity: {}",
            deckId, oldCardId, newCardId, targetZone, quantity);
        return deckService.changeDeckCardPrinting(deckId, oldCardId, newCardId, targetZone, quantity, userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public DeckImportResultResponse importDeckList(
        @Argument Long deckId,
        @Argument @NotBlank @Size(max = 50000) String text,
        @Argument Boolean replaceExisting,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        boolean replace = Boolean.TRUE.equals(replaceExisting);
        log.debug("GraphQL Mutation received: importDeckList for deck ID: {}, replaceExisting: {}", deckId, replace);
        return deckImportExportService.importDeckList(deckId, text, replace, userId);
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
