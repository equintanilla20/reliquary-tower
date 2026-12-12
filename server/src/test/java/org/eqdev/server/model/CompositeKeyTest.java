package org.eqdev.server.model;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class CompositeKeyTest {

    @Test
    void deckCardId_EqualityAndHashCode_ShouldMatchSameIds() {
        DeckCardId id1 = new DeckCardId(1L, 100L);
        DeckCardId id2 = new DeckCardId(1L, 100L);
        DeckCardId differentCard = new DeckCardId(1L, 200L);

        assertEquals(id1, id2);
        assertEquals(id1.hashCode(), id2.hashCode());
        assertNotEquals(id1, differentCard);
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
