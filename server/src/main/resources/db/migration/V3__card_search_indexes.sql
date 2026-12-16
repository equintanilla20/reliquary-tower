-- Enable pg_trgm for fast case-insensitive partial searches (LIKE '%...%') at full catalog scale
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram GIN indexes for partial text searches
CREATE INDEX IF NOT EXISTS idx_card_name_trgm
    ON card USING GIN (LOWER(card_name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_card_type_trgm
    ON card USING GIN (LOWER(card_type) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_card_colors_trgm
    ON card USING GIN (LOWER(card_colors) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_card_color_identity_trgm
    ON card USING GIN (LOWER(card_color_identity) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_card_keywords_trgm
    ON card USING GIN (LOWER(card_keywords) gin_trgm_ops);

-- Lowercase B-tree indexes for case-insensitive exact lookups
CREATE INDEX IF NOT EXISTS idx_card_rarity_lower
    ON card (LOWER(card_rarity));

CREATE INDEX IF NOT EXISTS idx_card_set_lower
    ON card (LOWER(card_set));

CREATE INDEX IF NOT EXISTS idx_card_set_name_lower
    ON card (LOWER(card_set_name));

-- GIN index for JSONB legality lookups
CREATE INDEX IF NOT EXISTS idx_card_legalities_gin
    ON card USING GIN (legalities);
