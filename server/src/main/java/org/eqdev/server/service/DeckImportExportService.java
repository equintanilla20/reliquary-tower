package org.eqdev.server.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.DeckImportResultResponse;
import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.exception.DeckAccessDeniedException;
import org.eqdev.server.exception.DeckNotFoundException;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckZone;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.security.DeckAccessPolicy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
public class DeckImportExportService {

    private static final List<DeckZone> EXPORT_ZONE_ORDER = List.of(
        DeckZone.COMMANDER,
        DeckZone.MAINBOARD,
        DeckZone.SIDEBOARD,
        DeckZone.MAYBEBOARD
    );

    private final DeckRepository deckRepository;
    private final CardRepository cardRepository;
    private final DeckListParser deckListParser;

    public DeckImportExportService(
        DeckRepository deckRepository,
        CardRepository cardRepository,
        DeckListParser deckListParser
    ) {
        this.deckRepository = deckRepository;
        this.cardRepository = cardRepository;
        this.deckListParser = deckListParser;
    }

    private record EntryKey(Long cardId, DeckZone zone) {}

    private record ResolvedEntry(Card card, DeckZone zone, int quantity) {}

    @Transactional
    public DeckImportResultResponse importDeckList(
        Long deckId,
        String text,
        boolean replaceExisting,
        Long userId
    ) {
        Deck deck = deckRepository.findWithCardsByDeckId(deckId)
            .orElseThrow(() -> new DeckNotFoundException("Deck with ID " + deckId + " not found"));

        if (!deck.getUser().getId().equals(userId)) {
            throw new DeckAccessDeniedException("Unauthorized access to deck " + deck.getDeckId());
        }

        DeckListParser.ParseResult parsed = deckListParser.parse(text);
        List<String> unmatchedLines = new ArrayList<>(parsed.invalidLines());

        Map<String, List<Card>> cardsByNameLower = new HashMap<>();
        Map<String, List<Card>> cardsByFlavorLower = new HashMap<>();
        if (!parsed.parsedLines().isEmpty()) {
            Set<String> lookupNamesLower = new LinkedHashSet<>();
            for (DeckListParser.ParsedLine line : parsed.parsedLines()) {
                String lower = line.cardName().toLowerCase(Locale.ROOT);
                lookupNamesLower.add(lower);
                if (lower.contains("//")) {
                    for (String part : lower.split("//")) {
                        String trimmedPart = part.trim();
                        if (!trimmedPart.isEmpty()) {
                            lookupNamesLower.add(trimmedPart);
                        }
                    }
                }
            }

            for (Card card : cardRepository.findByCardNamesIgnoreCase(lookupNamesLower)) {
                if (card.getCardName() != null) {
                    cardsByNameLower
                        .computeIfAbsent(card.getCardName().toLowerCase(Locale.ROOT), ignored -> new ArrayList<>())
                        .add(card);
                }
            }
            for (Card card : cardRepository.findByFlavorNamesIgnoreCase(lookupNamesLower)) {
                if (card.getFlavorName() != null) {
                    cardsByFlavorLower
                        .computeIfAbsent(card.getFlavorName().toLowerCase(Locale.ROOT), ignored -> new ArrayList<>())
                        .add(card);
                }
            }
        }

        Map<String, List<Card>> frontFaceCache = new HashMap<>();
        Map<EntryKey, ResolvedEntry> aggregated = new LinkedHashMap<>();
        int importedCount = 0;

        for (DeckListParser.ParsedLine line : parsed.parsedLines()) {
            String nameKey = line.cardName().toLowerCase(Locale.ROOT);
            List<Card> candidates = cardsByNameLower.get(nameKey);

            if (candidates == null || candidates.isEmpty()) {
                candidates = cardsByFlavorLower.get(nameKey);
            }

            if ((candidates == null || candidates.isEmpty()) && line.cardName().contains("//")) {
                // Support "Flavor Name // Oracle Name" exports where each side is a single-faced name
                for (String part : line.cardName().split("//")) {
                    String partKey = part.trim().toLowerCase(Locale.ROOT);
                    if (partKey.isEmpty()) continue;
                    candidates = cardsByFlavorLower.get(partKey);
                    if (candidates != null && !candidates.isEmpty()) break;
                    candidates = cardsByNameLower.get(partKey);
                    if (candidates != null && !candidates.isEmpty()) break;
                }
            }

            if ((candidates == null || candidates.isEmpty()) && !line.cardName().contains("//")) {
                candidates = frontFaceCache.computeIfAbsent(nameKey, ignored -> {
                    List<Card> byOracleFront = cardRepository.findByFrontFaceNameIgnoreCase(line.cardName());
                    if (byOracleFront != null && !byOracleFront.isEmpty()) {
                        return byOracleFront;
                    }
                    return cardRepository.findByFrontFaceFlavorNameIgnoreCase(line.cardName());
                });
            }

            if (candidates == null || candidates.isEmpty()) {
                unmatchedLines.add(line.rawLine());
                continue;
            }

            Card chosen = selectPreferredPrinting(candidates, line.setCode(), line.collectorNumber());
            EntryKey key = new EntryKey(chosen.getCardId(), line.zone());
            aggregated.merge(
                key,
                new ResolvedEntry(chosen, line.zone(), line.quantity()),
                (existing, incoming) -> new ResolvedEntry(
                    existing.card(),
                    existing.zone(),
                    existing.quantity() + incoming.quantity()
                )
            );
            importedCount += line.quantity();
        }

        if (replaceExisting) {
            deck.getDeckCards().clear();
            deckRepository.saveAndFlush(deck);
        }

        for (ResolvedEntry resolved : aggregated.values()) {
            Optional<DeckCard> existingEntry = deck.getDeckCards().stream()
                .filter(dc -> dc.getId().getCardId().equals(resolved.card().getCardId())
                    && dc.getZone() == resolved.zone())
                .findFirst();

            if (existingEntry.isPresent()) {
                DeckCard dc = existingEntry.get();
                dc.setQuantity(dc.getQuantity() + resolved.quantity());
            } else {
                deck.getDeckCards().add(new DeckCard(deck, resolved.card(), resolved.quantity(), resolved.zone()));
            }
        }

        Deck saved = deckRepository.save(deck);
        log.info("Deck imported: deckId={}, userId={}, importedCount={}, unmatchedCount={}, replaceExisting={}",
            deckId, userId, importedCount, unmatchedLines.size(), replaceExisting);
        return new DeckImportResultResponse(DeckResponse.from(saved), importedCount, unmatchedLines);
    }

    @Transactional(readOnly = true)
    public String exportDeckList(Long deckId) {
        return exportDeckList(deckId, null, false);
    }

    @Transactional(readOnly = true)
    public String exportDeckList(Long deckId, Long viewerUserId, boolean isAdmin) {
        Deck deck = deckRepository.findWithCardsByDeckId(deckId)
            .orElseThrow(() -> new DeckNotFoundException("Deck with ID " + deckId + " not found"));
        DeckAccessPolicy.requireReadable(deck, viewerUserId, isAdmin);

        List<DeckCard> allEntries = deck.getDeckCards() == null ? List.of() : deck.getDeckCards();
        List<String> sections = new ArrayList<>();

        for (DeckZone zone : EXPORT_ZONE_ORDER) {
            List<DeckCard> zoneEntries = allEntries.stream()
                .filter(dc -> dc.getZone() == zone && dc.getCard() != null && dc.getCard().getCardName() != null)
                .sorted(Comparator
                    .comparing((DeckCard dc) -> dc.getCard().getCardName().toLowerCase(Locale.ROOT))
                    .thenComparing(
                        dc -> dc.getCard().getCardSet() != null ? dc.getCard().getCardSet().toLowerCase(Locale.ROOT) : "",
                        Comparator.naturalOrder()
                    )
                    .thenComparing(dc -> dc.getCard().getCardId(), Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();

            if (zoneEntries.isEmpty()) {
                continue;
            }

            StringBuilder section = new StringBuilder(zoneHeader(zone));
            for (DeckCard entry : zoneEntries) {
                section.append('\n').append(formatLine(entry));
            }
            sections.add(section.toString());
        }

        return String.join("\n\n", sections);
    }

    private Card selectPreferredPrinting(
        List<Card> candidates,
        String requestedSetCode,
        String requestedCollectorNumber
    ) {
        Comparator<Card> byLowestCardId = Comparator.comparing(
            Card::getCardId,
            Comparator.nullsLast(Comparator.naturalOrder())
        );

        if (requestedSetCode != null && !requestedSetCode.isBlank()) {
            List<Card> setMatches = candidates.stream()
                .filter(c -> c.getCardSet() != null && c.getCardSet().equalsIgnoreCase(requestedSetCode))
                .toList();

            if (!setMatches.isEmpty()) {
                if (requestedCollectorNumber != null && !requestedCollectorNumber.isBlank()) {
                    Optional<Card> exactCollector = setMatches.stream()
                        .filter(c -> c.getCollectorNumber() != null
                            && c.getCollectorNumber().equalsIgnoreCase(requestedCollectorNumber))
                        .min(byLowestCardId);
                    if (exactCollector.isPresent()) {
                        return exactCollector.get();
                    }

                    String normalizedReq = stripCollectorSymbols(requestedCollectorNumber);
                    Optional<Card> normalizedCollector = setMatches.stream()
                        .filter(c -> c.getCollectorNumber() != null
                            && stripCollectorSymbols(c.getCollectorNumber()).equalsIgnoreCase(normalizedReq))
                        .min(byLowestCardId);
                    if (normalizedCollector.isPresent()) {
                        return normalizedCollector.get();
                    }
                }

                return setMatches.stream()
                    .min(byLowestCardId)
                    .orElse(setMatches.get(0));
            }
        }

        return candidates.stream()
            .min(byLowestCardId)
            .orElse(candidates.get(0));
    }

    private String stripCollectorSymbols(String collectorNumber) {
        return collectorNumber.replaceAll("[★☆†‡]", "").trim();
    }

    private String zoneHeader(DeckZone zone) {
        return switch (zone) {
            case COMMANDER -> "Commander";
            case MAINBOARD -> "Deck";
            case SIDEBOARD -> "Sideboard";
            case MAYBEBOARD -> "Maybeboard";
        };
    }

    private String formatLine(DeckCard entry) {
        Card card = entry.getCard();
        int qty = entry.getQuantity() != null ? entry.getQuantity() : 1;
        String set = card.getCardSet();
        if (set != null && !set.isBlank()) {
            return qty + " " + card.getCardName() + " (" + set.trim().toUpperCase(Locale.ROOT) + ")";
        }
        return qty + " " + card.getCardName();
    }
}
