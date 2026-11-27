CREATE TABLE boards (
    id CHAR(36) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    name VARCHAR(100) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    INDEX boards_user_updated_at (user_id, updated_at),
    UNIQUE KEY boards_user_id_id (user_id, id),
    CONSTRAINT boards_user_id_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO boards (id, user_id, name, created_at, updated_at)
VALUES ('347e085a-304a-4055-ab8f-38f17d26754e', '847e085a-304a-4055-ab8f-38f17d26754e', 'Mijn eerste bord', CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6));

ALTER TABLE mind_clutters
    ADD COLUMN board_id CHAR(36) NULL AFTER user_id;

UPDATE mind_clutters
SET board_id = '347e085a-304a-4055-ab8f-38f17d26754e'
WHERE board_id IS NULL;

ALTER TABLE mind_clutters
    MODIFY COLUMN board_id CHAR(36) NOT NULL,
    DROP INDEX mind_clutters_user_updated_at,
    ADD INDEX mind_clutters_user_board_updated_at (user_id, board_id, updated_at),
    ADD CONSTRAINT mind_clutters_board_id_fk
        FOREIGN KEY (user_id, board_id) REFERENCES boards (user_id, id)
        ON DELETE CASCADE;
