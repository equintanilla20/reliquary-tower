-- 1. Remove unnecessary BIGSERIAL sequences/defaults from foreign key columns
ALTER TABLE deck ALTER COLUMN user_id DROP DEFAULT;
ALTER SEQUENCE IF EXISTS deck_user_id_seq OWNED BY NONE;
DROP SEQUENCE IF EXISTS deck_user_id_seq;

ALTER TABLE deck_card
    ALTER COLUMN deck_id DROP DEFAULT,
    ALTER COLUMN card_id DROP DEFAULT;
ALTER SEQUENCE IF EXISTS deck_card_deck_id_seq OWNED BY NONE;
ALTER SEQUENCE IF EXISTS deck_card_card_id_seq OWNED BY NONE;
DROP SEQUENCE IF EXISTS deck_card_deck_id_seq, deck_card_card_id_seq;

ALTER TABLE user_inventory
    ALTER COLUMN user_id DROP DEFAULT,
    ALTER COLUMN card_id DROP DEFAULT;
ALTER SEQUENCE IF EXISTS user_inventory_user_id_seq OWNED BY NONE;
ALTER SEQUENCE IF EXISTS user_inventory_card_id_seq OWNED BY NONE;
DROP SEQUENCE IF EXISTS user_inventory_user_id_seq, user_inventory_card_id_seq;

-- 2. Enforce NOT NULL defaults on role and quantity columns to match JPA entities
UPDATE app_user SET role = 'USER' WHERE role IS NULL;
ALTER TABLE app_user ALTER COLUMN role SET NOT NULL;

UPDATE deck_card SET quantity = 1 WHERE quantity IS NULL;
ALTER TABLE deck_card
    ALTER COLUMN quantity SET NOT NULL,
    ALTER COLUMN quantity SET DEFAULT 1;

-- 3. Add stable external Scryfall UUID for idempotent card upserts/re-syncs
ALTER TABLE card ADD COLUMN IF NOT EXISTS scryfall_id UUID;
ALTER TABLE card ADD CONSTRAINT uq_card_scryfall_id UNIQUE (scryfall_id);

-- 4. Include is_foil in user_inventory primary key so users can track both foil and non-foil copies
UPDATE user_inventory SET quantity = 1 WHERE quantity IS NULL;
UPDATE user_inventory SET is_foil = FALSE WHERE is_foil IS NULL;

ALTER TABLE user_inventory
    ALTER COLUMN quantity SET NOT NULL,
    ALTER COLUMN quantity SET DEFAULT 1,
    ALTER COLUMN is_foil SET NOT NULL,
    ALTER COLUMN is_foil SET DEFAULT FALSE;

ALTER TABLE user_inventory DROP CONSTRAINT user_inventory_pkey;
ALTER TABLE user_inventory ADD CONSTRAINT user_inventory_pkey PRIMARY KEY (user_id, card_id, is_foil);
