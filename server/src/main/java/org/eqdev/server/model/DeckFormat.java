package org.eqdev.server.model;

import java.util.Optional;

public enum DeckFormat {
    CASUAL(null),
    STANDARD("standard"),
    COMMANDER("commander");

    private final String scryfallLegalityKey;

    DeckFormat(String scryfallLegalityKey) {
        this.scryfallLegalityKey = scryfallLegalityKey;
    }

    public Optional<String> getScryfallLegalityKey() {
        return Optional.ofNullable(scryfallLegalityKey);
    }
}
