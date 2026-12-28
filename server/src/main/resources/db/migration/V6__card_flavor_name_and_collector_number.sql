-- Add Scryfall flavor_name (Secret Lair / Universes Beyond reskins) and collector_number
ALTER TABLE card
    ADD COLUMN IF NOT EXISTS flavor_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS collector_number VARCHAR(32);

CREATE INDEX IF NOT EXISTS idx_card_flavor_name_lower
    ON card (LOWER(flavor_name));

CREATE INDEX IF NOT EXISTS idx_card_flavor_name_trgm
    ON card USING GIN (LOWER(flavor_name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_card_set_collector
    ON card (LOWER(card_set), LOWER(collector_number));
