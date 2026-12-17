-- 1. Add deck format column (defaults to CASUAL for existing decks)
ALTER TABLE deck
    ADD COLUMN IF NOT EXISTS format VARCHAR(32) NOT NULL DEFAULT 'CASUAL';

-- 2. Add deck_card zone column and include zone in the composite primary key
ALTER TABLE deck_card
    ADD COLUMN IF NOT EXISTS zone VARCHAR(20) NOT NULL DEFAULT 'MAINBOARD';

ALTER TABLE deck_card DROP CONSTRAINT deck_card_pkey;
ALTER TABLE deck_card ADD CONSTRAINT deck_card_pkey PRIMARY KEY (deck_id, card_id, zone);

-- 3. Add lowercase B-tree index on card_name for fast exact-name printing lookups
CREATE INDEX IF NOT EXISTS idx_card_name_lower
    ON card (LOWER(card_name));
