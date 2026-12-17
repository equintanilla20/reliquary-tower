package org.eqdev.server.model;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class CompositeKeyTest {

    @Test
    void deckCardId_EqualityAndHashCode_ShouldMatchSameIdsAndZone() {
        DeckCardId defaultMainboard = new DeckCardId(1L, 100L);
        DeckCardId explicitMainboard = new DeckCardId(1L, 100L, DeckZone.MAINBOARD);
        DeckCardId sideboard = new DeckCardId(1L, 100L, DeckZone.SIDEBOARD);
        DeckCardId differentCard = new DeckCardId(1L, 200L, DeckZone.MAINBOARD);

        assertEquals(defaultMainboard, explicitMainboard);
        assertEquals(defaultMainboard.hashCode(), explicitMainboard.hashCode());
        assertNotEquals(explicitMainboard, sideboard);
        assertNotEquals(explicitMainboard, differentCard);
    }

    @Test
    void userInventoryId_FoilAndNonFoil_ShouldBeDistinctKeys() {
        UserInventoryId nonFoilDefault = new UserInventoryId(1L, 100L);
        UserInventoryId nonFoilExplicit = new UserInventoryId(1L, 100L, false);
        UserInventoryId foil = new UserInventoryId(1L, 100L, true);

        assertEquals(nonFoilDefault, nonFoilExplicit);
        assertEquals(nonFoilDefault.hashCode(), nonFoilExplicit.hashCode());
        assertNotEquals(nonFoilExplicit, foil);
    }
}
