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
        if (!parsed.parsedLines().isEmpty()) {
            Set<String> cardNamesLower = parsed.parsedLines().stream()
                .map(line -> line.cardName().toLowerCase(Locale.ROOT))
                .collect(Collectors.toCollection(LinkedHashSet::new));

            for (Card card : cardRepository.findByCardNamesIgnoreCase(cardNamesLower)) {
                if (card.getCardName() != null) {
                    cardsByNameLower
                        .computeIfAbsent(card.getCardName().toLowerCase(Locale.ROOT), ignored -> new ArrayList<>())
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

            if ((candidates == null || candidates.isEmpty()) && !line.cardName().contains("//")) {
                candidates = frontFaceCache.computeIfAbsent(
                    nameKey,
                    ignored -> cardRepository.findByFrontFaceNameIgnoreCase(line.cardName())
                );
            }

            if (candidates == null || candidates.isEmpty()) {
                unmatchedLines.add(line.rawLine());
                continue;
            }

            Card chosen = selectPreferredPrinting(candidates, line.setCode());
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

    private Card selectPreferredPrinting(List<Card> candidates, String requestedSetCode) {
        Comparator<Card> byLowestCardId = Comparator.comparing(
            Card::getCardId,
            Comparator.nullsLast(Comparator.naturalOrder())
        );

        if (requestedSetCode != null && !requestedSetCode.isBlank()) {
            Optional<Card> exactSetMatch = candidates.stream()
                .filter(c -> c.getCardSet() != null && c.getCardSet().equalsIgnoreCase(requestedSetCode))
                .min(byLowestCardId);
            if (exactSetMatch.isPresent()) {
                return exactSetMatch.get();
            }
        }

        return candidates.stream()
            .min(byLowestCardId)
            .orElse(candidates.get(0));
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
