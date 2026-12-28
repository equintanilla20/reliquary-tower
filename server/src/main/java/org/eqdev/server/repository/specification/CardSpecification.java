package org.eqdev.server.repository.specification;

import org.eqdev.server.dto.CardFilter;
import org.eqdev.server.model.Card;
import org.springframework.data.jpa.domain.Specification;

import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

public class CardSpecification {

    public static Specification<Card> fromFilter(CardFilter filter) {
        Specification<Card> spec = (root, query, cb) -> cb.conjunction();
        if (filter == null) {
            return spec;
        }
        if (filter.cardName() != null) {
            spec = spec.and(hasCardName(filter.cardName()));
        }
        if (filter.cardRarity() != null) {
            spec = spec.and(hasCardRarity(filter.cardRarity()));
        }
        if (filter.cardType() != null) {
            spec = spec.and(hasCardType(filter.cardType()));
        }
        if (filter.cardColors() != null && !filter.cardColors().isEmpty()) {
            for (String color : filter.cardColors()) {
                spec = spec.and(hasCardColors(color));
            }
        }
        if (filter.cardSet() != null) {
            spec = spec.and(hasCardSet(filter.cardSet()));
        }
        if (filter.format() != null && filter.status() != null) {
            spec = spec.and(isLegalIn(filter.format(), filter.status()));
        }
        if (filter.cmc() != null) {
            spec = spec.and(hasCmc(filter.cmc()));
        }
        if (filter.cardKeywords() != null && !filter.cardKeywords().isEmpty()) {
            for (String keyword : filter.cardKeywords()) {
                spec = spec.and(hasCardKeywords(keyword));
            }
        }
        return spec;
    }

    public static Specification<Card> distinctByCardName(Specification<Card> filterSpec) {
        return (root, query, cb) -> {
            Subquery<Long> subquery = query.subquery(Long.class);
            Root<Card> subRoot = subquery.from(Card.class);
            subquery.select(cb.min(subRoot.get("cardId")));
            if (filterSpec != null) {
                Predicate subPredicate = filterSpec.toPredicate(subRoot, query, cb);
                if (subPredicate != null) {
                    subquery.where(subPredicate);
                }
            }
            subquery.groupBy(subRoot.get("cardName"));
            return root.get("cardId").in(subquery);
        };
    }

    public static Specification<Card> hasCardName(String cardName) {
        return (root, query, cb) -> {
            String pattern = "%" + cardName.toLowerCase() + "%";
            return cb.or(
                cb.like(cb.lower(root.get("cardName")), pattern),
                cb.like(cb.lower(root.get("flavorName")), pattern)
            );
        };
    }

    public static Specification<Card> hasCmc(Double cmc) {
        return (root, query, cb) ->
            cb.equal(root.get("cmc"), cmc);
    }

    public static Specification<Card> hasCardRarity(String rarity) {
        return (root, query, cb) ->
            cb.equal(cb.lower(root.get("cardRarity")), rarity.toLowerCase());
    }

    public static Specification<Card> hasCardType(String type) {
        return (root, query, cb) ->
            cb.like(cb.lower(root.get("cardType")), "%" + type.toLowerCase() + "%");
    }

    public static Specification<Card> hasCardColors(String color) {
        return (root, query, cb) ->
            cb.like(cb.lower(root.get("cardColors")), "%" + color.toLowerCase() + "%");
    }

    public static Specification<Card> hasCardColorIdentity(String colorIdentity) {
        return (root, query, cb) ->
            cb.like(cb.lower(root.get("cardColorIdentity")), "%" + colorIdentity.toLowerCase() + "%");
    }

    public static Specification<Card> hasCardSet(String set) {
        return (root, query, cb) ->
            cb.equal(cb.lower(root.get("cardSet")), set.toLowerCase());
    }

    public static Specification<Card> hasCardSetName(String setName) {
        return (root, query, cb) ->
            cb.equal(cb.lower(root.get("cardSetName")), setName.toLowerCase());
    }

    public static Specification<Card> hasCardKeywords(String keywords) {
        return (root, query, cb) ->
            cb.like(cb.lower(root.get("cardKeywords")), "%" + keywords.toLowerCase() + "%");
    }

    public static Specification<Card> isLegalIn(String format, String status) {
        return (root, query, cb) -> {
            if (format == null || status == null) {
                return cb.conjunction();
            }
            return cb.equal(
                cb.function("jsonb_extract_path_text", String.class,
                    root.get("legalities"), cb.literal(format)),
                status
            );
        };
    }
}
