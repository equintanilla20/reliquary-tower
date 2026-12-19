package org.eqdev.server.model;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;

@Entity
@Table(name = "Deck")
@EntityListeners(AuditingEntityListener.class)
public class Deck {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long deckId;

    @Column(name = "deck_name", nullable = false)
    private String deckName;

    @Enumerated(EnumType.STRING)
    @Column(name = "format", nullable = false, length = 32)
    private DeckFormat format = DeckFormat.CASUAL;

    @Enumerated(EnumType.STRING)
    @Column(name = "visibility", nullable = false, length = 20)
    private DeckVisibility visibility = DeckVisibility.PUBLIC;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private AppUser user;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "deck", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<DeckCard> cards = new ArrayList<>();

    private String notes;

    public Deck() {}

    // Getters
    public Long getDeckId() { return deckId; }
    public String getDeckName() { return deckName; }
    public DeckFormat getFormat() { return format; }
    public DeckVisibility getVisibility() { return visibility; }
    public AppUser getUser() { return user; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public String getNotes() { return notes; }
    public List<DeckCard> getDeckCards() { return cards; }

    // Setters
    public void setDeckId(Long deckId) { this.deckId = deckId; }
    public void setDeckName(String deckName) { this.deckName = deckName; }
    public void setFormat(DeckFormat format) { this.format = format != null ? format : DeckFormat.CASUAL; }
    public void setVisibility(DeckVisibility visibility) {
        this.visibility = visibility != null ? visibility : DeckVisibility.PUBLIC;
    }
    public void setUser(AppUser user) { this.user = user; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public void setNotes(String notes) { this.notes = notes; }
    public void setDeckCards(List<DeckCard> cards) { this.cards = cards; }
}
