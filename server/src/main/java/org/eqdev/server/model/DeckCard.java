package org.eqdev.server.model;

import java.util.Objects;

import jakarta.persistence.*;

@Entity
@Table(name = "deck_card")
public class DeckCard {

    @EmbeddedId
    private DeckCardId id;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("deckId")
    @JoinColumn(name = "deck_id", nullable = false)
    private Deck deck;

    @ManyToOne(fetch = FetchType.LAZY)
    @MapsId("cardId")
    @JoinColumn(name = "card_id", nullable = false)
    private Card card;

    @Column(name = "quantity", nullable = false)
    private Integer quantity;

    public DeckCard() {}

    public DeckCard(Deck deck, Card card, Integer quantity) {
        this(deck, card, quantity, DeckZone.MAINBOARD);
    }

    public DeckCard(Deck deck, Card card, Integer quantity, DeckZone zone) {
        this.deck = deck;
        this.card = card;
        this.quantity = quantity;
        this.id = new DeckCardId(deck.getDeckId(), card.getCardId(), zone);
    }

    public DeckCardId getId() { return id; }
    public Deck getDeck() { return deck; }
    public Card getCard() { return card; }
    public Integer getQuantity() { return quantity; }
    public DeckZone getZone() { return id != null && id.getZone() != null ? id.getZone() : DeckZone.MAINBOARD; }

    public void setId(DeckCardId id) { this.id = id; }
    public void setDeck(Deck deck) { this.deck = deck; }
    public void setCard(Card card) { this.card = card; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public void setZone(DeckZone zone) {
        if (this.id == null) {
            this.id = new DeckCardId();
        }
        this.id.setZone(zone);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        DeckCard deckCard = (DeckCard) o;
        return Objects.equals(id, deckCard.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}
