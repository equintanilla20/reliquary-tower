package org.eqdev.server.service;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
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
    private final CardRepository cardRepository;

    public CardService(CardRepository cardRepository) {
        this.cardRepository = cardRepository;
    }

    public List<CardResponse> allCards(int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by("cardName").ascending());
        return cardRepository.findAll(pageable).getContent().stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByName(String cardName, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by("cardName").ascending());
        return cardRepository.findByCardNameContainingIgnoreCase(cardName, pageable).stream()
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsAdvanced(CardFilter filter, int page, int size) {
        Specification<Card> spec = (root, query, criteriaBuilder) -> criteriaBuilder.conjunction();

        if (filter.cardName() != null) {
            spec = spec.and(CardSpecification.hasCardName(filter.cardName()));
        }

        if (filter.cardRarity() != null) {
            spec = spec.and(CardSpecification.hasCardRarity(filter.cardRarity()));
        }

        if (filter.cardType() != null) {
            spec = spec.and(CardSpecification.hasCardType(filter.cardType()));
        }

        if (filter.cardColors() != null && !filter.cardColors().isEmpty()) {
            for (String color : filter.cardColors()) {
                spec = spec.and(CardSpecification.hasCardColors(color));
            }
        }

        if (filter.cardSet() != null) {
            spec = spec.and(CardSpecification.hasCardSet(filter.cardSet()));
        }

        if (filter.format() != null && filter.status() != null) {
            spec = spec.and(CardSpecification.isLegalIn(filter.format(), filter.status()));
        }

        if (filter.cmc() != null) {
            spec = spec.and((root, query, criteriaBuilder) ->
                criteriaBuilder.equal(root.get("cmc"), filter.cmc()));
        }

        if (filter.cardKeywords() != null && !filter.cardKeywords().isEmpty()) {
            for (String keyword : filter.cardKeywords()) {
                spec = spec.and(CardSpecification.hasCardKeywords(keyword));
            }
        }

        Pageable pageable = PageRequest.of(page, size, Sort.by("cardName").ascending());

        List<Card> allCards = cardRepository.findAll(spec, pageable).getContent();
        return allCards.stream()
            .collect(Collectors.toMap(
                Card::getCardName,
                card -> card,
                (existing, replacement) -> existing,
                LinkedHashMap::new))
            .values()
            .stream()
            .map(CardResponse::from)
            .toList();
    }

    public Optional<CardResponse> getCardById(Long cardId) {
        return cardRepository.findCardByCardId(cardId).map(CardResponse::from);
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
        return cardRepository.findAll().stream()
            .filter(card -> card.getCardRarity() != null && card.getCardRarity().equalsIgnoreCase(rarity))
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByType(String type) {
        return cardRepository.findAll().stream()
            .filter(card -> card.getCardType() != null && card.getCardType().equalsIgnoreCase(type))
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByColor(String color) {
        return cardRepository.findAll().stream()
            .filter(card -> card.getCardColors() != null && card.getCardColors().toLowerCase().contains(color.toLowerCase()))
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsByColorIdentity(String colorIdentity) {
        return cardRepository.findAll().stream()
            .filter(card -> card.getCardColorIdentity() != null && card.getCardColorIdentity().toLowerCase().contains(colorIdentity.toLowerCase()))
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsBySet(String set) {
        return cardRepository.findAll().stream()
            .filter(card -> card.getCardSet() != null && card.getCardSet().equalsIgnoreCase(set))
            .map(CardResponse::from)
            .toList();
    }

    public List<CardResponse> searchCardsBySetName(String setName) {
        return cardRepository.findAll().stream()
            .filter(card -> card.getCardSetName() != null && card.getCardSetName().equalsIgnoreCase(setName))
            .map(CardResponse::from)
            .toList();
    }
}
