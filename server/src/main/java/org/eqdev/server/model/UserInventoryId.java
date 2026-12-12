package org.eqdev.server.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.Objects;

@Embeddable
public class UserInventoryId implements Serializable {

    private Long userId;
    private Long cardId;

    @Column(name = "is_foil", nullable = false)
    private boolean isFoil;

    public UserInventoryId() {}

    public UserInventoryId(Long userId, Long cardId) {
        this(userId, cardId, false);
    }

    public UserInventoryId(Long userId, Long cardId, boolean isFoil) {
        this.userId = userId;
        this.cardId = cardId;
        this.isFoil = isFoil;
    }

    // Getters
    public Long getUserId() { return userId; }
    public Long getCardId() { return cardId; }
    public boolean isFoil() { return isFoil; }

    // Setters
    public void setUserId(Long userId) { this.userId = userId; }
    public void setCardId(Long cardId) { this.cardId = cardId; }
    public void setFoil(boolean isFoil) { this.isFoil = isFoil; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        UserInventoryId that = (UserInventoryId) o;
        return isFoil == that.isFoil
                && Objects.equals(userId, that.userId)
                && Objects.equals(cardId, that.cardId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId, cardId, isFoil);
    }
}
