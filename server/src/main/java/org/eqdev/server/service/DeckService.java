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
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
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
        return createDeck(deckName, userId, DeckFormat.CASUAL);
    }

    public DeckResponse createDeck(String deckName, Long userId, DeckFormat format) {
        Deck deck = new Deck();
        AppUser user = appUserRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));
        deck.setDeckName(deckName);
        deck.setFormat(format != null ? format : DeckFormat.CASUAL);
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
        return updateDeck(deckId, deckName, userId, null, null);
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId, String notes) {
        return updateDeck(deckId, deckName, userId, null, notes);
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId, DeckFormat format, String notes) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        deck.setDeckName(deckName);
        if (format != null) {
            deck.setFormat(format);
        }
        if (notes != null) {
            deck.setNotes(notes);
        }
        return DeckResponse.from(deckRepository.save(deck));
    }

    public DeckResponse addCardToDeck(Long deckId, Long cardId, int quantity, Long userId) {
        return addCardToDeck(deckId, cardId, quantity, DeckZone.MAINBOARD, userId);
    }

    public DeckResponse addCardToDeck(Long deckId, Long cardId, int quantity, DeckZone zone, Long userId) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        DeckZone targetZone = zone != null ? zone : DeckZone.MAINBOARD;

        Card card = cardRepository.findById(cardId)
            .orElseThrow(() -> new CardNotFoundException("Card with ID " + cardId + " not found"));

        Optional<DeckCard> existing = findDeckCard(deck, cardId, targetZone);
        if (existing.isPresent()) {
            DeckCard dc = existing.get();
            dc.setQuantity(dc.getQuantity() + quantity);
        } else {
            deck.getDeckCards().add(new DeckCard(deck, card, quantity, targetZone));
        }

        return DeckResponse.from(deckRepository.save(deck));
    }

    public DeckResponse removeCardFromDeck(Long deckId, Long cardId, int quantityToRemove, Long userId) {
        return removeCardFromDeck(deckId, cardId, quantityToRemove, DeckZone.MAINBOARD, userId);
    }

    public DeckResponse removeCardFromDeck(
        Long deckId,
        Long cardId,
        int quantityToRemove,
        DeckZone zone,
        Long userId
    ) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        DeckZone targetZone = zone != null ? zone : DeckZone.MAINBOARD;

        DeckCard dc = findDeckCard(deck, cardId, targetZone)
            .orElseThrow(() -> new CardNotFoundException(
                "Card with ID " + cardId + " not found in deck " + deckId + " (" + targetZone + ")"
            ));

        int newQuantity = dc.getQuantity() - quantityToRemove;
        if (newQuantity > 0) {
            dc.setQuantity(newQuantity);
        } else {
            deck.getDeckCards().remove(dc);
        }

        return DeckResponse.from(deckRepository.save(deck));
    }

    public DeckResponse moveCardZone(
        Long deckId,
        Long cardId,
        DeckZone fromZone,
        DeckZone toZone,
        Integer quantity,
        Long userId
    ) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);

        DeckCard source = findDeckCard(deck, cardId, fromZone)
            .orElseThrow(() -> new CardNotFoundException(
                "Card with ID " + cardId + " not found in deck " + deckId + " (" + fromZone + ")"
            ));

        if (fromZone == toZone) {
            return DeckResponse.from(deck);
        }

        int moveQty = (quantity == null || quantity >= source.getQuantity())
            ? source.getQuantity()
            : quantity;

        int remaining = source.getQuantity() - moveQty;
        if (remaining > 0) {
            source.setQuantity(remaining);
        } else {
            deck.getDeckCards().remove(source);
        }

        Optional<DeckCard> target = findDeckCard(deck, cardId, toZone);
        if (target.isPresent()) {
            target.get().setQuantity(target.get().getQuantity() + moveQty);
        } else {
            deck.getDeckCards().add(new DeckCard(deck, source.getCard(), moveQty, toZone));
        }

        return DeckResponse.from(deckRepository.save(deck));
    }

    public DeckResponse changeDeckCardPrinting(
        Long deckId,
        Long oldCardId,
        Long newCardId,
        DeckZone zone,
        Integer quantity,
        Long userId
    ) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        DeckZone targetZone = zone != null ? zone : DeckZone.MAINBOARD;

        DeckCard source = findDeckCard(deck, oldCardId, targetZone)
            .orElseThrow(() -> new CardNotFoundException(
                "Card with ID " + oldCardId + " not found in deck " + deckId + " (" + targetZone + ")"
            ));

        Card newCard = cardRepository.findById(newCardId)
            .orElseThrow(() -> new CardNotFoundException("Card with ID " + newCardId + " not found"));

        Card oldCard = source.getCard() != null
            ? source.getCard()
            : cardRepository.findById(oldCardId)
                .orElseThrow(() -> new CardNotFoundException("Card with ID " + oldCardId + " not found"));

        String oldName = oldCard.getCardName();
        String newName = newCard.getCardName();
        if (oldName == null || newName == null || !oldName.equalsIgnoreCase(newName)) {
            throw new IllegalArgumentException(
                "Cannot swap printing: '" + oldName + "' and '" + newName + "' are different cards"
            );
        }

        if (oldCardId.equals(newCardId)) {
            return DeckResponse.from(deck);
        }

        int swapQty = (quantity == null || quantity >= source.getQuantity())
            ? source.getQuantity()
            : quantity;

        int remaining = source.getQuantity() - swapQty;
        if (remaining > 0) {
            source.setQuantity(remaining);
        } else {
            deck.getDeckCards().remove(source);
        }

        Optional<DeckCard> target = findDeckCard(deck, newCardId, targetZone);
        if (target.isPresent()) {
            target.get().setQuantity(target.get().getQuantity() + swapQty);
        } else {
            deck.getDeckCards().add(new DeckCard(deck, newCard, swapQty, targetZone));
        }

        return DeckResponse.from(deckRepository.save(deck));
    }

    @Transactional(readOnly = true)
    public DeckResponse getDeckById(Long deckId) {
        return DeckResponse.from(findDeckEntityById(deckId));
    }

    private Optional<DeckCard> findDeckCard(Deck deck, Long cardId, DeckZone zone) {
        return deck.getDeckCards().stream()
            .filter(dc -> dc.getId().getCardId().equals(cardId) && dc.getZone() == zone)
            .findFirst();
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
