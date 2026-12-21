package org.eqdev.server.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckVisibility;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DeckRepository extends JpaRepository<Deck, Long>, JpaSpecificationExecutor<Deck> {

    @Override
    @EntityGraph(attributePaths = {"user", "cards"})
    List<Deck> findAll();

    @Override
    @EntityGraph(attributePaths = {"user", "cards"})
    Optional<Deck> findById(Long deckId);

    @EntityGraph(attributePaths = {"user", "cards"})
    List<Deck> findByDeckIdIn(Collection<Long> deckIds);

    @EntityGraph(attributePaths = {"user", "cards"})
    List<Deck> findByUserId(Long userId);

    @EntityGraph(attributePaths = {"user", "cards"})
    List<Deck> findByUserUsername(String username);

    @EntityGraph(attributePaths = {"user", "cards"})
    List<Deck> findByUserUsernameAndVisibility(String username, DeckVisibility visibility);

    @EntityGraph(attributePaths = {"user", "cards"})
    Optional<Deck> findByDeckIdAndUserUsername(Long deckId, String username);

    @EntityGraph(attributePaths = {"user", "cards", "cards.card"})
    Optional<Deck> findWithCardsByDeckId(Long deckId);

    @Query("""
        SELECT d.deckId
        FROM Deck d
        WHERE d.visibility = :visibility
          AND d.format IN :formats
          AND LOWER(d.deckName) LIKE CONCAT('%', LOWER(:query), '%')
        ORDER BY d.createdAt DESC, d.deckId DESC
        """)
    List<Long> findDeckIdsByVisibilityAndFilters(
        @Param("visibility") DeckVisibility visibility,
        @Param("formats") Collection<DeckFormat> formats,
        @Param("query") String query,
        Pageable pageable
    );

    @Query("""
        SELECT d.deckId
        FROM Deck d
        WHERE d.visibility = :visibility
          AND EXISTS (
              SELECT 1 FROM DeckCard dc
              WHERE dc.deck = d AND LOWER(dc.card.cardName) = LOWER(:cardName)
          )
        ORDER BY d.createdAt DESC, d.deckId DESC
        """)
    List<Long> findDeckIdsByVisibilityAndCardName(
        @Param("visibility") DeckVisibility visibility,
        @Param("cardName") String cardName,
        Pageable pageable
    );
}
