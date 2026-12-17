package org.eqdev.server.model;

import java.io.Serializable;
import java.util.Objects;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

@Embeddable
public class DeckCardId implements Serializable {
    private Long deckId;
    private Long cardId;

    @Enumerated(EnumType.STRING)
    @Column(name = "zone", nullable = false, length = 20)
    private DeckZone zone = DeckZone.MAINBOARD;

    public DeckCardId() {}

    public DeckCardId(Long deckId, Long cardId) {
        this(deckId, cardId, DeckZone.MAINBOARD);
    }

    public DeckCardId(Long deckId, Long cardId, DeckZone zone) {
        this.deckId = deckId;
        this.cardId = cardId;
        this.zone = zone != null ? zone : DeckZone.MAINBOARD;
    }

    // Getters
    public Long getDeckId() { return deckId; }
    public Long getCardId() { return cardId; }
    public DeckZone getZone() { return zone; }

    // Setters
    public void setDeckId(Long deckId) { this.deckId = deckId; }
    public void setCardId(Long cardId) { this.cardId = cardId; }
    public void setZone(DeckZone zone) { this.zone = zone != null ? zone : DeckZone.MAINBOARD; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        DeckCardId that = (DeckCardId) o;
        return Objects.equals(deckId, that.deckId)
                && Objects.equals(cardId, that.cardId)
                && zone == that.zone;
    }

    @Override
    public int hashCode() {
        return Objects.hash(deckId, cardId, zone);
    }
}
