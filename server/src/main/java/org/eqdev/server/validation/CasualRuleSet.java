package org.eqdev.server.validation;

import java.util.List;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckFormat;
import org.springframework.stereotype.Component;

@Component
public class CasualRuleSet implements DeckFormatRuleSet {

    @Override
    public DeckFormat getFormat() {
        return DeckFormat.CASUAL;
    }

    @Override
    public List<DeckViolationResponse> validate(Deck deck) {
        return List.of();
    }
}
