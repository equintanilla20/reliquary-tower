package org.eqdev.server.validation;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.dto.response.ViolationCode;
import org.eqdev.server.model.Card;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckCard;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckZone;
import org.springframework.stereotype.Component;

@Component
public class CommanderRuleSet implements DeckFormatRuleSet {

    static final int EXACT_DECK_SIZE = 100;
    static final int DEFAULT_MAX_COPIES = 1;

    private static final Set<String> VALID_COLORS = Set.of("W", "U", "B", "R", "G");
    private static final Pattern LEGENDARY_WORD = Pattern.compile("\\blegendary\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern CREATURE_WORD = Pattern.compile("\\bcreature\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern CAN_BE_COMMANDER_TEXT = Pattern.compile(
        "can be your commander",
        Pattern.CASE_INSENSITIVE
    );

    private final CommonDeckRules commonRules;
    private final CommanderPairingValidator pairingValidator;

    public CommanderRuleSet(CommonDeckRules commonRules, CommanderPairingValidator pairingValidator) {
        this.commonRules = commonRules;
        this.pairingValidator = pairingValidator;
    }

    @Override
    public DeckFormat getFormat() {
        return DeckFormat.COMMANDER;
    }

    @Override
    public List<DeckViolationResponse> validate(Deck deck) {
        List<DeckViolationResponse> violations = new ArrayList<>();

        int mainboardCount = commonRules.countByZone(deck, DeckZone.MAINBOARD);
        int sideboardCount = commonRules.countByZone(deck, DeckZone.SIDEBOARD);
        int commanderCount = commonRules.countByZone(deck, DeckZone.COMMANDER);

        if (sideboardCount > 0) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.ZONE_NOT_ALLOWED,
                "Commander decks cannot have cards in the SIDEBOARD zone",
                DeckZone.SIDEBOARD
            ));
        }

        List<DeckCard> commanderEntries = deck.getDeckCards() == null
            ? List.of()
            : deck.getDeckCards().stream()
                .filter(dc -> dc.getZone() == DeckZone.COMMANDER)
                .toList();

        validateCommanders(commanderEntries, commanderCount, violations);

        int totalSize = commanderCount + mainboardCount;
        if (totalSize < EXACT_DECK_SIZE) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.DECK_SIZE_TOO_SMALL,
                String.format(
                    "Commander decks must have exactly %d cards across COMMANDER and MAINBOARD (currently %d)",
                    EXACT_DECK_SIZE,
                    totalSize
                ),
                DeckZone.MAINBOARD
            ));
        } else if (totalSize > EXACT_DECK_SIZE) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.DECK_SIZE_TOO_LARGE,
                String.format(
                    "Commander decks must have exactly %d cards across COMMANDER and MAINBOARD (currently %d)",
                    EXACT_DECK_SIZE,
                    totalSize
                ),
                DeckZone.MAINBOARD
            ));
        }

        List<DeckCard> playableEntries = commonRules.extractPlayableEntries(deck);
        violations.addAll(commonRules.checkCopyLimits(playableEntries, DEFAULT_MAX_COPIES));

        if (!commanderEntries.isEmpty()) {
            validateColorIdentity(commanderEntries, deck, violations);
        }

        DeckFormat.COMMANDER.getScryfallLegalityKey()
            .ifPresent(key -> violations.addAll(commonRules.checkFormatLegality(playableEntries, key)));

        return violations;
    }

    private void validateCommanders(
        List<DeckCard> commanderEntries,
        int commanderCount,
        List<DeckViolationResponse> violations
    ) {
        if (commanderCount == 0) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.COMMANDER_REQUIRED,
                "Commander decks must designate a commander in the COMMANDER zone",
                DeckZone.COMMANDER
            ));
            return;
        }

        boolean validBackgroundPair = false;
        if (commanderCount > 2) {
            violations.add(DeckViolationResponse.deckLevel(
                ViolationCode.INVALID_COMMANDER_COUNT,
                String.format("Commander decks may have 1 or 2 commanders (currently %d)", commanderCount),
                DeckZone.COMMANDER
            ));
        } else if (commanderEntries.size() == 1 && commanderCount == 2) {
            DeckCard duplicate = commanderEntries.get(0);
            violations.add(DeckViolationResponse.cardLevel(
                ViolationCode.INVALID_COMMANDER_COUNT,
                "Cannot use two copies of the same card as commanders",
                duplicate.getCard() != null ? duplicate.getCard().getCardId() : null,
                duplicate.getCard() != null ? duplicate.getCard().getCardName() : null,
                DeckZone.COMMANDER
            ));
        } else if (commanderEntries.size() == 2 && commanderCount == 2) {
            Card first = commanderEntries.get(0).getCard();
            Card second = commanderEntries.get(1).getCard();
            validBackgroundPair = pairingValidator.isValidBackgroundPair(first, second);
            pairingValidator.validatePairing(first, second).ifPresent(violations::add);
        }

        for (DeckCard commanderEntry : commanderEntries) {
            Card commander = commanderEntry.getCard();
            if (commander == null) {
                continue;
            }
            if (validBackgroundPair && pairingValidator.isLegendaryBackground(commander)) {
                continue;
            }
            if (!isEligibleCommander(commander)) {
                violations.add(DeckViolationResponse.cardLevel(
                    ViolationCode.INVALID_COMMANDER_TYPE,
                    String.format(
                        "'%s' cannot be a commander (must be a Legendary Creature or state 'can be your commander')",
                        commander.getCardName()
                    ),
                    commander.getCardId(),
                    commander.getCardName(),
                    DeckZone.COMMANDER
                ));
            }
        }
    }

    boolean isEligibleCommander(Card card) {
        if (card == null) {
            return false;
        }
        if (card.getCardType() != null) {
            String frontFaceType = card.getCardType().split("\\s*//\\s*", 2)[0];
            if (LEGENDARY_WORD.matcher(frontFaceType).find() && CREATURE_WORD.matcher(frontFaceType).find()) {
                return true;
            }
        }
        return card.getCardText() != null && CAN_BE_COMMANDER_TEXT.matcher(card.getCardText()).find();
    }

    private void validateColorIdentity(
        List<DeckCard> commanderEntries,
        Deck deck,
        List<DeckViolationResponse> violations
    ) {
        Set<String> allowedColors = new LinkedHashSet<>();
        for (DeckCard commanderEntry : commanderEntries) {
            allowedColors.addAll(parseColorIdentity(commanderEntry.getCard()));
        }

        if (deck.getDeckCards() == null) {
            return;
        }

        for (DeckCard entry : deck.getDeckCards()) {
            if (entry.getZone() != DeckZone.MAINBOARD || entry.getCard() == null) {
                continue;
            }
            Card card = entry.getCard();
            Set<String> cardColors = parseColorIdentity(card);
            Set<String> disallowed = cardColors.stream()
                .filter(color -> !allowedColors.contains(color))
                .collect(Collectors.toCollection(LinkedHashSet::new));
            if (!disallowed.isEmpty()) {
                violations.add(DeckViolationResponse.cardLevel(
                    ViolationCode.COLOR_IDENTITY_VIOLATION,
                    String.format(
                        "'%s' has color identity %s outside the commander's color identity (%s)",
                        card.getCardName(),
                        String.join(",", cardColors),
                        allowedColors.isEmpty() ? "Colorless" : String.join(",", allowedColors)
                    ),
                    card.getCardId(),
                    card.getCardName(),
                    DeckZone.MAINBOARD
                ));
            }
        }
    }

    static Set<String> parseColorIdentity(Card card) {
        if (card == null || card.getCardColorIdentity() == null || card.getCardColorIdentity().isBlank()) {
            return Set.of();
        }
        return Arrays.stream(card.getCardColorIdentity().split(","))
            .map(token -> token.trim().toUpperCase(Locale.ROOT))
            .filter(VALID_COLORS::contains)
            .collect(Collectors.toCollection(LinkedHashSet::new));
    }
}
