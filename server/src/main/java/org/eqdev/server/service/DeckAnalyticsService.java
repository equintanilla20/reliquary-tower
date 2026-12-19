package org.eqdev.server.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.ColorCountResponse;
import org.eqdev.server.dto.response.DeckCardOwnershipResponse;
import org.eqdev.server.dto.response.DeckOwnershipSummaryResponse;
import org.eqdev.server.dto.response.DeckStatsResponse;
import org.eqdev.server.dto.response.ManaCurveBucketResponse;
import org.eqdev.server.dto.response.TypeCountResponse;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.model.UserInventory;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.eqdev.server.security.DeckAccessPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class DeckAnalyticsService {

    private static final List<String> COLOR_ORDER = List.of("W", "U", "B", "R", "G", "C");
    private static final Set<String> WUBRG_COLORS = Set.of("W", "U", "B", "R", "G");
    private static final List<String> CANONICAL_TYPES = List.of(
        "Creature", "Instant", "Sorcery", "Artifact", "Enchantment", "Planeswalker", "Land", "Battle"
    );
    private static final Map<String, Pattern> TYPE_PATTERNS = CANONICAL_TYPES.stream()
        .collect(Collectors.toMap(
            type -> type,
            type -> Pattern.compile("\\b" + Pattern.quote(type) + "\\b", Pattern.CASE_INSENSITIVE),
            (a, b) -> a,
            LinkedHashMap::new
        ));
    private static final Pattern LAND_WORD = TYPE_PATTERNS.get("Land");

    private final DeckRepository deckRepository;
    private final UserInventoryRepository userInventoryRepository;

    public DeckAnalyticsService(
        DeckRepository deckRepository,
        UserInventoryRepository userInventoryRepository
    ) {
        this.deckRepository = deckRepository;
        this.userInventoryRepository = userInventoryRepository;
    }

    public DeckOwnershipSummaryResponse getDeckOwnership(Long deckId, Long userId) {
        return getDeckOwnership(deckId, userId, false);
    }

    public DeckOwnershipSummaryResponse getDeckOwnership(Long deckId, Long userId, boolean isAdmin) {
        Deck deck = findDeckWithCards(deckId);
        DeckAccessPolicy.requireReadable(deck, userId, isAdmin);

        List<DeckCard> playableEntries = (deck.getDeckCards() == null ? List.<DeckCard>of() : deck.getDeckCards())
            .stream()
            .filter(dc -> dc.getZone() != DeckZone.MAYBEBOARD && dc.getCard() != null && dc.getCard().getCardName() != null)
            .sorted(Comparator
                .comparingInt((DeckCard dc) -> zonePriority(dc.getZone()))
                .thenComparing(dc -> dc.getCard().getCardName().toLowerCase(Locale.ROOT))
                .thenComparing(dc -> dc.getCard().getCardId(), Comparator.nullsLast(Comparator.naturalOrder())))
            .toList();

        if (playableEntries.isEmpty()) {
            return new DeckOwnershipSummaryResponse(0, 0, 0, 100.0, List.of());
        }

        Set<String> cardNamesLower = playableEntries.stream()
            .map(dc -> dc.getCard().getCardName().toLowerCase(Locale.ROOT))
            .collect(Collectors.toCollection(LinkedHashSet::new));

        List<UserInventory> matchingInventory = userInventoryRepository.findByUserIdAndCardNamesIgnoreCase(
            userId,
            cardNamesLower
        );

        Map<String, Integer> ownedByCardName = new HashMap<>();
        Map<Long, Integer> ownedByCardId = new HashMap<>();
        for (UserInventory item : matchingInventory) {
            int qty = item.getQuantity() != null ? item.getQuantity() : 0;
            if (qty <= 0 || item.getCard() == null || item.getCard().getCardName() == null) {
                continue;
            }
            String nameKey = item.getCard().getCardName().toLowerCase(Locale.ROOT);
            ownedByCardName.merge(nameKey, qty, Integer::sum);
            if (item.getCard().getCardId() != null) {
                ownedByCardId.merge(item.getCard().getCardId(), qty, Integer::sum);
            }
        }

        // Compute summary totals grouped by cardName so multiple printings/zones share the user's pool cleanly
        Map<String, Integer> neededByCardName = new LinkedHashMap<>();
        for (DeckCard entry : playableEntries) {
            int qty = entry.getQuantity() != null ? entry.getQuantity() : 0;
            String nameKey = entry.getCard().getCardName().toLowerCase(Locale.ROOT);
            neededByCardName.merge(nameKey, qty, Integer::sum);
        }

        int totalNeeded = 0;
        int totalOwned = 0;
        for (Map.Entry<String, Integer> entry : neededByCardName.entrySet()) {
            int needed = entry.getValue();
            int owned = ownedByCardName.getOrDefault(entry.getKey(), 0);
            totalNeeded += needed;
            totalOwned += Math.min(needed, owned);
        }
        int totalMissing = totalNeeded - totalOwned;
        double completionPercent = totalNeeded == 0
            ? 100.0
            : roundToTwoDecimals((totalOwned * 100.0) / totalNeeded);

        // Allocate remaining copies in zone priority order so sum(row.missing) == totalMissing
        Map<String, Integer> remainingByCardName = new HashMap<>(ownedByCardName);
        List<DeckCardOwnershipResponse> rows = new ArrayList<>(playableEntries.size());
        for (DeckCard entry : playableEntries) {
            Card card = entry.getCard();
            int needed = entry.getQuantity() != null ? entry.getQuantity() : 0;
            String nameKey = card.getCardName().toLowerCase(Locale.ROOT);
            int ownedAny = ownedByCardName.getOrDefault(nameKey, 0);
            int ownedExact = card.getCardId() != null ? ownedByCardId.getOrDefault(card.getCardId(), 0) : 0;

            int remaining = remainingByCardName.getOrDefault(nameKey, 0);
            int allocated = Math.min(needed, remaining);
            remainingByCardName.put(nameKey, remaining - allocated);
            int missing = needed - allocated;

            rows.add(new DeckCardOwnershipResponse(
                card.getCardId(),
                card.getCardName(),
                entry.getZone(),
                needed,
                ownedAny,
                ownedExact,
                missing
            ));
        }

        return new DeckOwnershipSummaryResponse(
            totalNeeded,
            totalOwned,
            totalMissing,
            completionPercent,
            rows
        );
    }

    public DeckStatsResponse getDeckStats(Long deckId) {
        return getDeckStats(deckId, null, false);
    }

    public DeckStatsResponse getDeckStats(Long deckId, Long viewerUserId, boolean isAdmin) {
        Deck deck = findDeckWithCards(deckId);
        DeckAccessPolicy.requireReadable(deck, viewerUserId, isAdmin);
        List<DeckCard> allEntries = deck.getDeckCards() == null ? List.of() : deck.getDeckCards();

        int mainboardCount = 0;
        int sideboardCount = 0;
        int commanderCount = 0;
        int maybeboardCount = 0;

        Map<Integer, Integer> curveBuckets = new TreeMap<>();
        Map<String, Integer> colorCounts = new LinkedHashMap<>();
        for (String color : COLOR_ORDER) {
            colorCounts.put(color, 0);
        }
        Map<String, Integer> typeCounts = new LinkedHashMap<>();
        for (String type : CANONICAL_TYPES) {
            typeCounts.put(type, 0);
        }

        int nonLandSpellCount = 0;
        double nonLandCmcSum = 0.0;

        for (DeckCard entry : allEntries) {
            int qty = entry.getQuantity() != null ? entry.getQuantity() : 0;
            DeckZone zone = entry.getZone();
            switch (zone) {
                case MAINBOARD -> mainboardCount += qty;
                case SIDEBOARD -> sideboardCount += qty;
                case COMMANDER -> commanderCount += qty;
                case MAYBEBOARD -> maybeboardCount += qty;
            }

            if (qty <= 0 || (zone != DeckZone.MAINBOARD && zone != DeckZone.COMMANDER) || entry.getCard() == null) {
                continue;
            }

            Card card = entry.getCard();
            String frontFaceType = extractFrontFaceType(card);

            for (Map.Entry<String, Pattern> typePattern : TYPE_PATTERNS.entrySet()) {
                if (typePattern.getValue().matcher(frontFaceType).find()) {
                    typeCounts.merge(typePattern.getKey(), qty, Integer::sum);
                }
            }

            if (!isFrontFaceLand(frontFaceType)) {
                double cmc = card.getCmc() != null ? card.getCmc() : 0.0;
                int bucket = (int) Math.floor(Math.max(0.0, cmc));
                curveBuckets.merge(bucket, qty, Integer::sum);
                nonLandSpellCount += qty;
                nonLandCmcSum += cmc * qty;

                Set<String> colors = parseColors(card.getCardColors());
                if (colors.isEmpty()) {
                    colorCounts.merge("C", qty, Integer::sum);
                } else {
                    for (String color : colors) {
                        colorCounts.merge(color, qty, Integer::sum);
                    }
                }
            }
        }

        double averageCmc = nonLandSpellCount == 0
            ? 0.0
            : roundToTwoDecimals(nonLandCmcSum / nonLandSpellCount);

        List<ManaCurveBucketResponse> manaCurve = curveBuckets.entrySet().stream()
            .map(e -> new ManaCurveBucketResponse(e.getKey(), e.getValue()))
            .toList();

        List<ColorCountResponse> colorDistribution = colorCounts.entrySet().stream()
            .map(e -> new ColorCountResponse(e.getKey(), e.getValue()))
            .toList();

        List<TypeCountResponse> typeBreakdown = typeCounts.entrySet().stream()
            .filter(e -> e.getValue() > 0)
            .map(e -> new TypeCountResponse(e.getKey(), e.getValue()))
            .toList();

        return new DeckStatsResponse(
            mainboardCount,
            sideboardCount,
            commanderCount,
            maybeboardCount,
            averageCmc,
            manaCurve,
            colorDistribution,
            typeBreakdown
        );
    }

    private Deck findDeckWithCards(Long deckId) {
        return deckRepository.findWithCardsByDeckId(deckId)
            .orElseThrow(() -> new DeckNotFoundException("Deck with ID " + deckId + " not found"));
    }

    private static int zonePriority(DeckZone zone) {
        return switch (zone) {
            case COMMANDER -> 0;
            case MAINBOARD -> 1;
            case SIDEBOARD -> 2;
            case MAYBEBOARD -> 3;
        };
    }

    private static String extractFrontFaceType(Card card) {
        if (card.getCardType() == null) {
            return "";
        }
        return card.getCardType().split("\\s*//\\s*", 2)[0];
    }

    private static boolean isFrontFaceLand(String frontFaceType) {
        return !frontFaceType.isEmpty() && LAND_WORD.matcher(frontFaceType).find();
    }

    private static Set<String> parseColors(String cardColors) {
        if (cardColors == null || cardColors.isBlank()) {
            return Set.of();
        }
        return Arrays.stream(cardColors.split(","))
            .map(token -> token.trim().toUpperCase(Locale.ROOT))
            .filter(WUBRG_COLORS::contains)
            .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private static double roundToTwoDecimals(double value) {
        return BigDecimal.valueOf(value)
            .setScale(2, RoundingMode.HALF_UP)
            .doubleValue();
    }
}
