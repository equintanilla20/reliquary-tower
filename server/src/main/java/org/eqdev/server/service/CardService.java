package org.eqdev.server.service;

import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.eqdev.server.dto.CardFilter;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.model.Card;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.specification.CardSpecification;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CardService {
    private static final Sort SORT_BY_CARD_NAME = Sort.by("cardName").ascending();

    private final CardRepository cardRepository;

    public CardService(CardRepository cardRepository) {
        this.cardRepository = cardRepository;
    }

    public List<CardResponse> allCards(int page, int size) {
        Pageable pageable = PageRequest.of(page, size, SORT_BY_CARD_NAME);
        return cardRepository.findAll(pageable).getContent().stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByName(String cardName, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, SORT_BY_CARD_NAME);
        return cardRepository
            .findByCardNameContainingIgnoreCaseOrFlavorNameContainingIgnoreCase(cardName, cardName, pageable)
            .stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchAvatarCards(String query, int page, int size) {
        String trimmed = query == null ? "" : query.trim();
        Pageable pageable = PageRequest.of(page, size);
        return cardRepository.searchAvatarCards(trimmed, pageable).stream()
            .filter(CardService::isEligibleAvatarCard)
            .map(CardResponse::from)
            .toList();
    }

    public static boolean isEligibleAvatarType(String cardType) {
        if (cardType == null || cardType.isBlank()) {
            return false;
        }
        for (String face : cardType.split("//")) {
            String lower = face.toLowerCase(Locale.ROOT);
            if (lower.contains("planeswalker")) {
                return true;
            }
            if (lower.contains("legendary") && lower.contains("creature")) {
                return true;
            }
        }
        return false;
    }

    public static boolean isEligibleAvatarCard(Card card) {
        return card != null
            && isEligibleAvatarType(card.getCardType())
            && card.getArtCropUri() != null
            && !card.getArtCropUri().isBlank();
    }

    public List<CardResponse> searchCardsAdvanced(CardFilter filter, int page, int size) {
        Specification<Card> filterSpec = CardSpecification.fromFilter(filter);
        Specification<Card> distinctSpec = CardSpecification.distinctByCardName(filterSpec);
        Pageable pageable = PageRequest.of(page, size, SORT_BY_CARD_NAME);

        return cardRepository.findAll(distinctSpec, pageable).getContent().stream()
            .map(CardResponse::from)
            .toList();
    }

    public Optional<CardResponse> getCardById(Long cardId) {
        return cardRepository.findCardByCardId(cardId).map(CardResponse::from);
    }

    public List<CardResponse> getCardPrintings(String cardName) {
        return cardRepository.findAllPrintingsByCardName(cardName).stream()
            .map(CardResponse::from)
            .toList();
    }

    public Map<Long, CardResponse> getCardsByIds(Collection<Long> cardIds) {
        if (cardIds == null || cardIds.isEmpty()) {
            return Collections.emptyMap();
        }
        return cardRepository.findAllById(cardIds).stream()
            .map(CardResponse::from)
            .collect(Collectors.toMap(CardResponse::cardId, Function.identity(), (a, b) -> a));
    }

    public List<CardResponse> searchCardsByRarity(String rarity) {
        return cardRepository.findAll(CardSpecification.hasCardRarity(rarity), SORT_BY_CARD_NAME).stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByType(String type) {
        return cardRepository.findAll(CardSpecification.hasCardType(type), SORT_BY_CARD_NAME).stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByColor(String color) {
        return cardRepository.findAll(CardSpecification.hasCardColors(color), SORT_BY_CARD_NAME).stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByColorIdentity(String colorIdentity) {
        return cardRepository.findAll(CardSpecification.hasCardColorIdentity(colorIdentity), SORT_BY_CARD_NAME).stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsBySet(String set) {
        return cardRepository.findAll(CardSpecification.hasCardSet(set), SORT_BY_CARD_NAME).stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsBySetName(String setName) {
        return cardRepository.findAll(CardSpecification.hasCardSetName(setName), SORT_BY_CARD_NAME).stream()
            .map(CardResponse::from)
            .toList();
    }
}
