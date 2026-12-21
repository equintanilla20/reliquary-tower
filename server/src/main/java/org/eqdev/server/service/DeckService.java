package org.eqdev.server.service;

import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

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
import org.eqdev.server.model.DeckVisibility;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.security.DeckAccessPolicy;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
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
    public List<DeckResponse> publicDecks(String query, DeckFormat format, int page, int size) {
        Collection<DeckFormat> formats = format != null ? List.of(format) : EnumSet.allOf(DeckFormat.class);
        String normalizedQuery = query != null ? query.trim() : "";
        List<Long> deckIds = deckRepository.findDeckIdsByVisibilityAndFilters(
            DeckVisibility.PUBLIC,
            formats,
            normalizedQuery,
            PageRequest.of(page, size)
        );
        return loadDecksInOrder(deckIds);
    }

    @Transactional(readOnly = true)
    public List<DeckResponse> publicDecksContainingCard(String cardName, int page, int size) {
        List<Long> deckIds = deckRepository.findDeckIdsByVisibilityAndCardName(
            DeckVisibility.PUBLIC,
            cardName.trim(),
            PageRequest.of(page, size)
        );
        return loadDecksInOrder(deckIds);
    }

    private List<DeckResponse> loadDecksInOrder(List<Long> deckIds) {
        if (deckIds.isEmpty()) {
            return List.of();
        }
        Map<Long, Deck> byId = deckRepository.findByDeckIdIn(deckIds).stream()
            .collect(Collectors.toMap(Deck::getDeckId, Function.identity()));
        return deckIds.stream()
            .map(byId::get)
            .filter(Objects::nonNull)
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
        return allDecksForUser(username, null, false);
    }

    @Transactional(readOnly = true)
    public List<DeckResponse> allDecksForUser(String username, Long viewerUserId, boolean isAdmin) {
        if (viewerUserId == null && !isAdmin) {
            return deckRepository.findByUserUsernameAndVisibility(username, DeckVisibility.PUBLIC).stream()
                .map(DeckResponse::from)
                .toList();
        }
        return deckRepository.findByUserUsername(username).stream()
            .filter(deck -> DeckAccessPolicy.canView(deck, viewerUserId, isAdmin))
            .map(DeckResponse::from)
            .toList();
    }

    public DeckResponse createDeck(String deckName, Long userId) {
        return createDeck(deckName, userId, DeckFormat.CASUAL, DeckVisibility.PUBLIC);
    }

    public DeckResponse createDeck(String deckName, Long userId, DeckFormat format) {
        return createDeck(deckName, userId, format, DeckVisibility.PUBLIC);
    }

    public DeckResponse createDeck(String deckName, Long userId, DeckFormat format, DeckVisibility visibility) {
        Deck deck = new Deck();
        AppUser user = appUserRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));
        deck.setDeckName(deckName);
        deck.setFormat(format != null ? format : DeckFormat.CASUAL);
        deck.setVisibility(visibility != null ? visibility : DeckVisibility.PUBLIC);
        deck.setUser(user);
        Deck saved = deckRepository.save(deck);
        log.info("Deck created: deckId={}, userId={}, format={}, visibility={}",
            saved.getDeckId(), userId, saved.getFormat(), saved.getVisibility());
        return DeckResponse.from(saved);
    }

    public boolean deleteDeck(Long deckId, Long userId) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        deckRepository.deleteById(deckId);
        log.info("Deck deleted: deckId={}, userId={}", deckId, userId);
        return true;
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId) {
        return updateDeck(deckId, deckName, userId, null, null, null);
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId, String notes) {
        return updateDeck(deckId, deckName, userId, null, notes, null);
    }

    public DeckResponse updateDeck(Long deckId, String deckName, Long userId, DeckFormat format, String notes) {
        return updateDeck(deckId, deckName, userId, format, notes, null);
    }

    public DeckResponse updateDeck(
        Long deckId,
        String deckName,
        Long userId,
        DeckFormat format,
        String notes,
        DeckVisibility visibility
    ) {
        Deck deck = findDeckEntityById(deckId);
        verifyDeckOwnership(deck, userId);
        deck.setDeckName(deckName);
        if (format != null) {
            deck.setFormat(format);
        }
        if (notes != null) {
            deck.setNotes(notes);
        }
        if (visibility != null) {
            deck.setVisibility(visibility);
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
        return getDeckById(deckId, null, false);
    }

    @Transactional(readOnly = true)
    public DeckResponse getDeckById(Long deckId, Long viewerUserId, boolean isAdmin) {
        Deck deck = findDeckEntityById(deckId);
        DeckAccessPolicy.requireReadable(deck, viewerUserId, isAdmin);
        return DeckResponse.from(deck);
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
