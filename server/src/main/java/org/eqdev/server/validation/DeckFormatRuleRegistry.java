package org.eqdev.server.validation;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import org.eqdev.server.model.DeckFormat;
import org.springframework.stereotype.Component;

@Component
public class DeckFormatRuleRegistry {

    private final Map<DeckFormat, DeckFormatRuleSet> ruleSets = new EnumMap<>(DeckFormat.class);

    public DeckFormatRuleRegistry(List<DeckFormatRuleSet> discoveredRuleSets) {
        for (DeckFormatRuleSet ruleSet : discoveredRuleSets) {
            DeckFormat format = ruleSet.getFormat();
            if (ruleSets.put(format, ruleSet) != null) {
                throw new IllegalStateException("Duplicate DeckFormatRuleSet registered for format: " + format);
            }
        }
        for (DeckFormat format : DeckFormat.values()) {
            if (!ruleSets.containsKey(format)) {
                throw new IllegalStateException("Missing DeckFormatRuleSet implementation for format: " + format);
            }
        }
    }

    public DeckFormatRuleSet getRuleSet(DeckFormat format) {
        DeckFormat effective = format != null ? format : DeckFormat.CASUAL;
        DeckFormatRuleSet ruleSet = ruleSets.get(effective);
        if (ruleSet == null) {
            throw new IllegalArgumentException("Unsupported deck format: " + effective);
        }
        return ruleSet;
    }
}
