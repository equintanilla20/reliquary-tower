package org.eqdev.server.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.eqdev.server.model.DeckZone;
import org.springframework.stereotype.Component;

@Component
public class DeckListParser {

    private static final int MAX_LINE_QUANTITY = 999;

    private static final Pattern SECTION_HEADER_PATTERN = Pattern.compile(
        "^(commanders?|deck|mainboard|main\\s+deck|main|sideboard|side|maybeboard|considering)(?:\\s*\\(\\d+\\))?\\s*:?\\s*$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern SB_PREFIX_PATTERN = Pattern.compile("^SB:\\s*(.+)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRAILING_MARKER_PATTERN = Pattern.compile(
        "(?:\\s+\\*[A-Za-z0-9]+\\*|\\s+\\[(?:[^\\]]+)\\]|\\s+\\^(?:[^\\^]+)\\^|\\s+#\\S+|\\s+\\((?:F|E|Foil|Etched)\\))\\s*$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern QUANTITY_LINE_PATTERN = Pattern.compile("^(\\d+)\\s*[xX]?\\s+(.+)$");
    private static final Pattern SET_AND_COLLECTOR_PATTERN = Pattern.compile(
        "^(.+?)\\s+\\(([A-Za-z0-9]{2,10})\\)(?:\\s+([A-Za-z0-9★☆†‡\\-/]+))?\\s*$"
    );
    private static final Pattern SINGLE_SLASH_SEPARATOR = Pattern.compile("\\s+/\\s+");

    public record ParsedLine(
        int quantity,
        String cardName,
        String setCode,
        String collectorNumber,
        DeckZone zone,
        String rawLine
    ) {}

    public record ParseResult(
        List<ParsedLine> parsedLines,
        List<String> invalidLines
    ) {}

    public ParseResult parse(String text) {
        if (text == null || text.isBlank()) {
            return new ParseResult(List.of(), List.of());
        }

        List<ParsedLine> parsedLines = new ArrayList<>();
        List<String> invalidLines = new ArrayList<>();
        DeckZone currentZone = DeckZone.MAINBOARD;

        String[] rawLines = text.split("\\r?\\n");
        for (String rawLine : rawLines) {
            String trimmed = rawLine.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("//") || trimmed.startsWith("#")) {
                continue;
            }

            Optional<DeckZone> headerZone = parseSectionHeader(trimmed);
            if (headerZone.isPresent()) {
                currentZone = headerZone.get();
                continue;
            }

            DeckZone lineZone = currentZone;
            String working = trimmed;
            Matcher sbMatcher = SB_PREFIX_PATTERN.matcher(working);
            if (sbMatcher.matches()) {
                lineZone = DeckZone.SIDEBOARD;
                working = sbMatcher.group(1).trim();
            }

            working = stripTrailingMarkers(working);

            Matcher qtyMatcher = QUANTITY_LINE_PATTERN.matcher(working);
            if (!qtyMatcher.matches()) {
                invalidLines.add(trimmed);
                continue;
            }

            int quantity;
            try {
                quantity = Integer.parseInt(qtyMatcher.group(1));
            } catch (NumberFormatException ex) {
                invalidLines.add(trimmed);
                continue;
            }

            if (quantity < 1 || quantity > MAX_LINE_QUANTITY) {
                invalidLines.add(trimmed);
                continue;
            }

            String cardSpec = qtyMatcher.group(2).trim();
            String cardName;
            String setCode = null;
            String collectorNumber = null;

            Matcher setMatcher = SET_AND_COLLECTOR_PATTERN.matcher(cardSpec);
            if (setMatcher.matches()) {
                cardName = setMatcher.group(1).trim();
                setCode = setMatcher.group(2).trim().toLowerCase(Locale.ROOT);
                String rawCollector = setMatcher.group(3);
                if (rawCollector != null && !rawCollector.isBlank()) {
                    collectorNumber = rawCollector.trim();
                }
            } else {
                cardName = cardSpec;
            }

            cardName = SINGLE_SLASH_SEPARATOR.matcher(cardName).replaceAll(" // ").trim();

            if (cardName.isEmpty()) {
                invalidLines.add(trimmed);
                continue;
            }

            parsedLines.add(new ParsedLine(quantity, cardName, setCode, collectorNumber, lineZone, trimmed));
        }

        return new ParseResult(parsedLines, invalidLines);
    }

    private Optional<DeckZone> parseSectionHeader(String line) {
        Matcher matcher = SECTION_HEADER_PATTERN.matcher(line);
        if (!matcher.matches()) {
            return Optional.empty();
        }
        String keyword = matcher.group(1).toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        return switch (keyword) {
            case "commander", "commanders" -> Optional.of(DeckZone.COMMANDER);
            case "deck", "mainboard", "main", "main deck" -> Optional.of(DeckZone.MAINBOARD);
            case "sideboard", "side" -> Optional.of(DeckZone.SIDEBOARD);
            case "maybeboard", "considering" -> Optional.of(DeckZone.MAYBEBOARD);
            default -> Optional.empty();
        };
    }

    private String stripTrailingMarkers(String input) {
        String result = input;
        while (true) {
            Matcher matcher = TRAILING_MARKER_PATTERN.matcher(result);
            if (!matcher.find()) {
                break;
            }
            result = result.substring(0, matcher.start()).trim();
        }
        return result;
    }
}
