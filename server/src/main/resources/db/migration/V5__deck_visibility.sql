-- Add deck visibility column (defaults to PUBLIC for existing and new decks)
ALTER TABLE deck
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';
