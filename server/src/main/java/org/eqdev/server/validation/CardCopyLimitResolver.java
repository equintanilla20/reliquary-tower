package org.eqdev.server.validation;

import java.util.Locale;
import java.util.Map;
import java.util.OptionalInt;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.eqdev.server.model.Card;
import org.springframework.stereotype.Component;

@Component
public class CardCopyLimitResolver {

    private static final Pattern BASIC_WORD = Pattern.compile("\\bbasic\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern LAND_WORD = Pattern.compile("\\bland\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern UNLIMITED_TEXT = Pattern.compile(
        "a deck can have any number of cards named",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern CUSTOM_LIMIT_TEXT = Pattern.compile(
        "a deck can have up to ([a-z]+|\\d+) cards named",
        Pattern.CASE_INSENSITIVE
    );

    private static final Map<String, Integer> WORD_NUMBERS = Map.ofEntries(
        Map.entry("one", 1),
        Map.entry("two", 2),
        Map.entry("three", 3),
        Map.entry("four", 4),
        Map.entry("five", 5),
        Map.entry("six", 6),
        Map.entry("seven", 7),
        Map.entry("eight", 8),
        Map.entry("nine", 9),
        Map.entry("ten", 10),
        Map.entry("eleven", 11),
        Map.entry("twelve", 12),
        Map.entry("thirteen", 13),
        Map.entry("fourteen", 14),
        Map.entry("fifteen", 15),
        Map.entry("sixteen", 16),
        Map.entry("seventeen", 17),
        Map.entry("eighteen", 18),
        Map.entry("nineteen", 19),
        Map.entry("twenty", 20)
    );

    /**
     * Resolves the maximum number of copies allowed for the given card.
     * Returns {@link OptionalInt#empty()} when unlimited copies are permitted.
     */
    public OptionalInt resolveMaxCopies(Card card, int defaultMaxCopies) {
        if (card == null) {
            return OptionalInt.of(defaultMaxCopies);
        }
        if (isBasicLand(card)) {
            return OptionalInt.empty();
        }
        String text = card.getCardText();
        if (text != null && !text.isBlank()) {
            if (UNLIMITED_TEXT.matcher(text).find()) {
                return OptionalInt.empty();
            }
            Matcher customMatcher = CUSTOM_LIMIT_TEXT.matcher(text);
            if (customMatcher.find()) {
                OptionalInt parsed = parseNumberToken(customMatcher.group(1));
                if (parsed.isPresent()) {
                    return parsed;
                }
            }
        }
        return OptionalInt.of(defaultMaxCopies);
    }

    public boolean isBasicLand(Card card) {
        if (card == null || card.getCardType() == null) {
            return false;
        }
        String typeLine = card.getCardType();
        return BASIC_WORD.matcher(typeLine).find() && LAND_WORD.matcher(typeLine).find();
    }

    private OptionalInt parseNumberToken(String token) {
        if (token == null || token.isBlank()) {
            return OptionalInt.empty();
        }
        String normalized = token.trim().toLowerCase(Locale.ROOT);
        Integer wordValue = WORD_NUMBERS.get(normalized);
        if (wordValue != null) {
            return OptionalInt.of(wordValue);
        }
        try {
            int numeric = Integer.parseInt(normalized);
            return numeric > 0 ? OptionalInt.of(numeric) : OptionalInt.empty();
        } catch (NumberFormatException ex) {
            return OptionalInt.empty();
        }
    }
}
