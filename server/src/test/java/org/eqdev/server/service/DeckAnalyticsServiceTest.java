package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.ColorCountResponse;
import org.eqdev.server.dto.response.DeckCardOwnershipResponse;
import org.eqdev.server.dto.response.DeckOwnershipSummaryResponse;
import org.eqdev.server.dto.response.DeckStatsResponse;
import org.eqdev.server.dto.response.ManaCurveBucketResponse;
import org.eqdev.server.dto.response.TypeCountResponse;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.model.UserInventory;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DeckAnalyticsServiceTest {

    @Mock
    private DeckRepository deckRepository;

    @Mock
    private UserInventoryRepository userInventoryRepository;

    @InjectMocks
    private DeckAnalyticsService deckAnalyticsService;

    private AppUser user;
    private Deck deck;

    @BeforeEach
    void setUp() {
        user = new AppUser();
        user.setId(1L);
        user.setUsername("collector");

        deck = new Deck();
        deck.setDeckId(10L);
        deck.setDeckName("Izzet Tempo");
        deck.setFormat(DeckFormat.STANDARD);
        deck.setUser(user);
        deck.setDeckCards(new ArrayList<>());
    }

    @Test
    void getDeckOwnership_AnyPrintingAndFoilAggregation_ShouldCapPerCardAndAllocateAcrossZones() {
        Card boltDeckPrinting = buildCard(100L, "Lightning Bolt", "Instant", 1.0, "R");
        Card boltAltPrinting = buildCard(101L, "Lightning Bolt", "Instant", 1.0, "R");
        Card solRing = buildCard(200L, "Sol Ring", "Artifact", 1.0, null);
        Card counterspell = buildCard(300L, "Counterspell", "Instant", 2.0, "U");
        Card maybeCard = buildCard(400L, "Force of Will", "Instant", 5.0, "U");

        // Playable deck needs: 3 Bolt (MAIN) + 1 Bolt (SIDE) = 4 Bolt, 1 Sol Ring, 2 Counterspell -> 7 total needed
        deck.getDeckCards().add(new DeckCard(deck, boltDeckPrinting, 3, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, boltDeckPrinting, 1, DeckZone.SIDEBOARD));
        deck.getDeckCards().add(new DeckCard(deck, solRing, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, counterspell, 2, DeckZone.MAINBOARD));
        // MAYBEBOARD must be excluded
        deck.getDeckCards().add(new DeckCard(deck, maybeCard, 4, DeckZone.MAYBEBOARD));

        // User owns: 1 exact Bolt non-foil + 1 alt printing Bolt foil = 2 Bolt total;
        // 10 Sol Rings (must cap at 1 needed so completion never exceeds 100%);
        // 0 Counterspells
        List<UserInventory> inventory = List.of(
            new UserInventory(user, boltDeckPrinting, 1, false),
            new UserInventory(user, boltAltPrinting, 1, true),
            new UserInventory(user, solRing, 10, false)
        );

        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));
        when(userInventoryRepository.findByUserIdAndCardNamesIgnoreCase(eq(1L), anyCollection()))
            .thenReturn(inventory);

        DeckOwnershipSummaryResponse summary = deckAnalyticsService.getDeckOwnership(10L, 1L);

        assertEquals(7, summary.totalNeeded());
        assertEquals(3, summary.totalOwned()); // 2 Bolts + 1 Sol Ring (capped)
        assertEquals(4, summary.totalMissing()); // 2 Bolts + 2 Counterspells
        assertEquals(42.86, summary.completionPercent());
        assertEquals(4, summary.cards().size());

        // Verify per-row missing sums to totalMissing and exposes exact vs any printing
        int sumRowMissing = summary.cards().stream().mapToInt(DeckCardOwnershipResponse::missing).sum();
        assertEquals(summary.totalMissing(), sumRowMissing);

        DeckCardOwnershipResponse boltMain = summary.cards().stream()
            .filter(c -> c.cardName().equals("Lightning Bolt") && c.zone() == DeckZone.MAINBOARD)
            .findFirst()
            .orElseThrow();
        assertEquals(2, boltMain.ownedAnyPrinting());
        assertEquals(1, boltMain.ownedExactPrinting());
        assertEquals(1, boltMain.missing()); // 3 needed - 2 owned allocated to MAINBOARD first

        DeckCardOwnershipResponse boltSide = summary.cards().stream()
            .filter(c -> c.cardName().equals("Lightning Bolt") && c.zone() == DeckZone.SIDEBOARD)
            .findFirst()
            .orElseThrow();
        assertEquals(2, boltSide.ownedAnyPrinting());
        assertEquals(1, boltSide.ownedExactPrinting());
        assertEquals(1, boltSide.missing()); // 0 remaining after MAINBOARD allocation
    }

    @Test
    void getDeckOwnership_EmptyOrMaybeboardOnlyDeck_ShouldReturn100PercentWithoutQueryingInventory() {
        Card maybeCard = buildCard(400L, "Force of Will", "Instant", 5.0, "U");
        deck.getDeckCards().add(new DeckCard(deck, maybeCard, 4, DeckZone.MAYBEBOARD));

        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        DeckOwnershipSummaryResponse summary = deckAnalyticsService.getDeckOwnership(10L, 1L);

        assertEquals(0, summary.totalNeeded());
        assertEquals(0, summary.totalOwned());
        assertEquals(0, summary.totalMissing());
        assertEquals(100.0, summary.completionPercent());
        assertTrue(summary.cards().isEmpty());
        verifyNoInteractions(userInventoryRepository);
    }

    @Test
    void getDeckOwnership_MissingDeck_ShouldThrowDeckNotFoundException() {
        when(deckRepository.findWithCardsByDeckId(999L)).thenReturn(Optional.empty());

        assertThrows(DeckNotFoundException.class, () -> deckAnalyticsService.getDeckOwnership(999L, 1L));
    }

    @Test
    void privateDeck_ViewedByNonOwner_ShouldThrowNotFoundOnOwnershipAndStats() {
        deck.setVisibility(org.eqdev.server.model.DeckVisibility.PRIVATE);
        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        assertThrows(DeckNotFoundException.class, () -> deckAnalyticsService.getDeckOwnership(10L, 2L, false));
        assertThrows(DeckNotFoundException.class, () -> deckAnalyticsService.getDeckStats(10L, 2L, false));
        assertThrows(DeckNotFoundException.class, () -> deckAnalyticsService.getDeckStats(10L, null, false));
        assertEquals(100.0, deckAnalyticsService.getDeckOwnership(10L, 1L, false).completionPercent());
    }

    @Test
    void getDeckStats_ShouldComputeZoneCountsNonLandCurveColorsAndDualTypes() {
        Card commander = buildCard(1L, "Niv-Mizzet, Parun", "Legendary Creature — Dragon Wizard", 6.0, "U,R");
        Card bolt = buildCard(2L, "Lightning Bolt", "Instant", 1.0, "R");
        Card solemn = buildCard(3L, "Solemn Simulacrum", "Artifact Creature — Golem", 4.0, null);
        Card mdfcSpellLand = buildCard(4L, "Sink into Stupor // Soporific Springs", "Instant // Land", 3.0, "U");
        Card island = buildCard(5L, "Island", "Basic Land — Island", 0.0, null);
        Card sideboardCard = buildCard(6L, "Negate", "Instant", 2.0, "U");
        Card maybeCard = buildCard(7L, "Omniscience", "Enchantment", 10.0, "U");

        deck.getDeckCards().add(new DeckCard(deck, commander, 1, DeckZone.COMMANDER));
        deck.getDeckCards().add(new DeckCard(deck, bolt, 2, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, solemn, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, mdfcSpellLand, 1, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, island, 10, DeckZone.MAINBOARD));
        deck.getDeckCards().add(new DeckCard(deck, sideboardCard, 3, DeckZone.SIDEBOARD));
        deck.getDeckCards().add(new DeckCard(deck, maybeCard, 2, DeckZone.MAYBEBOARD));

        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        DeckStatsResponse stats = deckAnalyticsService.getDeckStats(10L);

        assertEquals(14, stats.mainboardCount());
        assertEquals(3, stats.sideboardCount());
        assertEquals(1, stats.commanderCount());
        assertEquals(2, stats.maybeboardCount());

        // Non-land spells in COMMANDER + MAINBOARD:
        // 1x cmc 6 + 2x cmc 1 + 1x cmc 4 + 1x cmc 3 = 15 / 5 = 3.0
        assertEquals(3.0, stats.averageCmc());

        Map<Integer, Integer> curve = stats.manaCurve().stream()
            .collect(Collectors.toMap(ManaCurveBucketResponse::cmc, ManaCurveBucketResponse::count));
        assertEquals(Map.of(1, 2, 3, 1, 4, 1, 6, 1), curve);

        Map<String, Integer> colors = stats.colorDistribution().stream()
            .collect(Collectors.toMap(ColorCountResponse::color, ColorCountResponse::count));
        assertEquals(0, colors.get("W"));
        assertEquals(2, colors.get("U")); // Niv-Mizzet + Sink into Stupor
        assertEquals(0, colors.get("B"));
        assertEquals(3, colors.get("R")); // Niv-Mizzet + 2 Bolts
        assertEquals(0, colors.get("G"));
        assertEquals(1, colors.get("C")); // Solemn Simulacrum only (Islands excluded!)

        Map<String, Integer> types = stats.typeBreakdown().stream()
            .collect(Collectors.toMap(TypeCountResponse::type, TypeCountResponse::count));
        assertEquals(2, types.get("Creature")); // Niv-Mizzet + Solemn Simulacrum
        assertEquals(1, types.get("Artifact")); // Solemn Simulacrum (dual type)
        assertEquals(3, types.get("Instant")); // 2 Bolts + Sink into Stupor front face
        assertEquals(10, types.get("Land")); // 10 Islands (MDFC back face not counted as front-face land)
        assertFalse(types.containsKey("Enchantment")); // Maybeboard excluded
    }

    @Test
    void getDeckStats_EmptyOrLandsOnlyDeck_ShouldReturnZeroAverageCmc() {
        Card island = buildCard(5L, "Island", "Basic Land — Island", 0.0, null);
        deck.getDeckCards().add(new DeckCard(deck, island, 20, DeckZone.MAINBOARD));
        when(deckRepository.findWithCardsByDeckId(10L)).thenReturn(Optional.of(deck));

        DeckStatsResponse stats = deckAnalyticsService.getDeckStats(10L);

        assertEquals(20, stats.mainboardCount());
        assertEquals(0.0, stats.averageCmc());
        assertTrue(stats.manaCurve().isEmpty());
        assertEquals(6, stats.colorDistribution().size());
        assertTrue(stats.colorDistribution().stream().allMatch(c -> c.count() == 0));
    }

    private Card buildCard(Long id, String name, String type, Double cmc, String colors) {
        Card c = new Card();
        c.setCardId(id);
        c.setCardName(name);
        c.setCardType(type);
        c.setCmc(cmc);
        c.setCardColors(colors);
        return c;
    }
}
