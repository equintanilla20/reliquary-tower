package org.eqdev.server.repository;

import java.util.Collection;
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
    List<Card> findByCardNameContainingIgnoreCaseOrFlavorNameContainingIgnoreCase(
        String cardName,
        String flavorName,
        Pageable pageable
    );
    Optional<Card> findCardByCardId(Long cardId);

    @Query("SELECT c FROM Card c WHERE LOWER(c.cardName) = LOWER(:cardName) ORDER BY c.cardSet ASC, c.cardId ASC")
    List<Card> findAllPrintingsByCardName(@Param("cardName") String cardName);

    @Query("SELECT c FROM Card c WHERE LOWER(c.cardName) IN :cardNames ORDER BY c.cardSet ASC, c.cardId ASC")
    List<Card> findByCardNamesIgnoreCase(@Param("cardNames") Collection<String> cardNames);

    @Query("SELECT c FROM Card c WHERE LOWER(c.flavorName) IN :flavorNames ORDER BY c.cardSet ASC, c.cardId ASC")
    List<Card> findByFlavorNamesIgnoreCase(@Param("flavorNames") Collection<String> flavorNames);

    @Query("SELECT c FROM Card c WHERE LOWER(c.cardName) LIKE CONCAT(LOWER(:frontFace), ' // %') ORDER BY c.cardSet ASC, c.cardId ASC")
    List<Card> findByFrontFaceNameIgnoreCase(@Param("frontFace") String frontFace);

    @Query("SELECT c FROM Card c WHERE LOWER(c.flavorName) LIKE CONCAT(LOWER(:frontFace), ' // %') ORDER BY c.cardSet ASC, c.cardId ASC")
    List<Card> findByFrontFaceFlavorNameIgnoreCase(@Param("frontFace") String frontFace);

    @Query("""
        SELECT c FROM Card c
        WHERE (LOWER(c.cardName) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(c.flavorName) LIKE LOWER(CONCAT('%', :query, '%')))
          AND c.artCropUri IS NOT NULL
          AND TRIM(c.artCropUri) <> ''
          AND (
              LOWER(c.cardType) LIKE '%planeswalker%'
              OR (LOWER(c.cardType) LIKE '%legendary%' AND LOWER(c.cardType) LIKE '%creature%')
          )
        ORDER BY c.cardName ASC, c.cardSet ASC, c.cardId ASC
        """)
    List<Card> searchAvatarCards(@Param("query") String query, Pageable pageable);
}
