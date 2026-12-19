package org.eqdev.server.security;

import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckVisibility;

public final class DeckAccessPolicy {

    private DeckAccessPolicy() {}

    public static boolean canView(Deck deck, Long viewerUserId, boolean isAdmin) {
        if (deck == null) {
            return false;
        }
        if (deck.getVisibility() != DeckVisibility.PRIVATE) {
            return true;
        }
        if (isAdmin) {
            return true;
        }
        return viewerUserId != null
            && deck.getUser() != null
            && viewerUserId.equals(deck.getUser().getId());
    }

    public static void requireReadable(Deck deck, Long viewerUserId, boolean isAdmin) {
        if (!canView(deck, viewerUserId, isAdmin)) {
            throw new DeckNotFoundException("Deck with ID " + deck.getDeckId() + " not found");
        }
    }
}
