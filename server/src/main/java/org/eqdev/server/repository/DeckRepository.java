package org.eqdev.server.repository;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckVisibility;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface DeckRepository extends JpaRepository<Deck, Long>, JpaSpecificationExecutor<Deck> {

    @Override
    @EntityGraph(attributePaths = {"user", "cards"})
    List<Deck> findAll();

    @Override
    @EntityGraph(attributePaths = {"user", "cards"})
    Optional<Deck> findById(Long deckId);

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
}
