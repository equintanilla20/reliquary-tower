package org.eqdev.server.repository;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.model.Card;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CardRepository extends JpaRepository<Card, Long>, JpaSpecificationExecutor<Card> {
    List<Card> findByCardNameContainingIgnoreCase(String cardName, Pageable pageable);
    Optional<Card> findCardByCardId(Long cardId);

    @Query("SELECT c FROM Card c WHERE LOWER(c.cardName) = LOWER(:cardName) ORDER BY c.cardSet ASC, c.cardId ASC")
    List<Card> findAllPrintingsByCardName(@Param("cardName") String cardName);
}
