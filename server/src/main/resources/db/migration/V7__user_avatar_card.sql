ALTER TABLE app_user
    ADD COLUMN avatar_card_id BIGINT REFERENCES card(card_id) ON DELETE SET NULL;

CREATE INDEX idx_app_user_avatar_card_id ON app_user(avatar_card_id);
