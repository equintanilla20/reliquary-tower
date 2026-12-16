package org.eqdev.server.service;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.exception.CardNotFoundException;
import org.eqdev.server.exception.DeckAccessDeniedException;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckCardId;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.DeckRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class DeckService {
    private final DeckRepository deckRepository;
    private final CardRepository cardRepository;
    private final AppUserRepository appUserRepository;

    public DeckService(DeckRepository deckRepository, AppUserRepository appUserRepository, CardRepository cardRepository) {
        this.deckRepository = deckRepository;
        this.cardRepository = cardRepository;
        this.appUserRepository = appUserRepository;
    }

    @Transactional(readOnly = true)
    public List<DeckResponse> allDecks() {
        return deckRepository.findAll().stream()
            .map(DeckResponse::from)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<DeckResponse> allDecksForUserId(Long userId) {
        return deckRepository.findByUserId(userId).stream()
            .map(DeckResponse::from)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<DeckResponse> allDecksForUser(String username) {
        return deckRepository.findByUserUsername(username).stream()
            .map(DeckResponse::from)
            .toList();
    }

    public DeckResponse createDeck(String deckName, Long userId) {
        Deck deck = new Deck();
        AppUser user = appUserRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));
        deck.setDeckName(deckName);
        deck.setUser(user);
        return DeckResponse.from(deckRepository.save(deck));
    }

    public boolean deleteDeck(Long deckId, Long userId) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        deckRepository.deleteById(deckId);
        return true;
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId) {
        return updateDeck(deckId, deckName, userId, null);
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId, String notes) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        deck.setDeckName(deckName);
        if (notes != null) {
            deck.setNotes(notes);
        }
        return DeckResponse.from(deckRepository.save(deck));
    }

    public DeckResponse addCardToDeck(Long deckId, Long cardId, int quantity, Long userId) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);

        Card card = cardRepository.findById(cardId)
            .orElseThrow(() -> new CardNotFoundException("Card with ID " + cardId + " not found"));

        Optional<DeckCard> existing = deck.getDeckCards().stream()
            .filter(dc -> dc.getId().getCardId().equals(cardId))
            .findFirst();

        if (existing.isPresent()) {
            DeckCard dc = existing.get();
            dc.setQuantity(dc.getQuantity() + quantity);
        } else {
            DeckCardId dcId = new DeckCardId(deckId, cardId);

            DeckCard deckCard = new DeckCard();
            deckCard.setId(dcId);
            deckCard.setDeck(deck);
            deckCard.setCard(card);
            deckCard.setQuantity(quantity);

            deck.getDeckCards().add(deckCard);
        }

        return DeckResponse.from(deckRepository.save(deck));
    }

    public DeckResponse removeCardFromDeck(Long deckId, Long cardId, int quantityToRemove, Long userId) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);

        Optional<DeckCard> existing = deck.getDeckCards().stream()
            .filter(dc -> dc.getId().getCardId().equals(cardId))
            .findFirst();

        if (existing.isPresent()) {
            DeckCard dc = existing.get();
            int newQuantity = dc.getQuantity() - quantityToRemove;

            if (newQuantity > 0) {
                dc.setQuantity(newQuantity);
            } else {
                deck.getDeckCards().remove(dc);
            }
        } else {
            throw new CardNotFoundException("Card with ID " + cardId + " not found in deck " + deckId);
        }

        return DeckResponse.from(deckRepository.save(deck));
    }

    @Transactional(readOnly = true)
    public DeckResponse getDeckById(Long deckId) {
        return DeckResponse.from(findDeckEntityById(deckId));
    }

    private Deck findDeckEntityById(Long deckId) {
        return deckRepository.findById(deckId)
            .orElseThrow(() -> new DeckNotFoundException("Deck with ID " + deckId + " not found"));
    }

    private void verifyDeckOwnership(Deck deck, Long userId) {
        if (!deck.getUser().getId().equals(userId)) {
            throw new DeckAccessDeniedException("Unauthorized access to deck " + deck.getDeckId());
        }
    }
}
