package org.eqdev.server.validation;

import java.util.List;

import org.eqdev.server.dto.response.DeckViolationResponse;
import org.eqdev.server.model.Deck;
import org.eqdev.server.model.DeckFormat;

public interface DeckFormatRuleSet {
    DeckFormat getFormat();

    List<DeckViolationResponse> validate(Deck deck);
}
