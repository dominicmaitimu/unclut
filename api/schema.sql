CREATE TABLE users (
    id CHAR(36) NOT NULL PRIMARY KEY,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO users (id)
VALUES ('847e085a-304a-4055-ab8f-38f17d26754e');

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

CREATE TABLE mind_clutters (
    id CHAR(36) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    board_id CHAR(36) NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    original_content TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    weight TINYINT UNSIGNED NOT NULL DEFAULT 3,
    status VARCHAR(40) NOT NULL DEFAULT 'thought',
    status_before_archive VARCHAR(40) NULL,
    category_id CHAR(36) NULL,
    archived TINYINT(1) NOT NULL DEFAULT 0,
    actions JSON NOT NULL,
    links JSON NOT NULL,
    notes JSON NOT NULL,
    map_position JSON NULL,
    INDEX mind_clutters_user_board_updated_at (user_id, board_id, updated_at),
    CONSTRAINT mind_clutters_user_id_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT mind_clutters_board_id_fk
        FOREIGN KEY (user_id, board_id) REFERENCES boards (user_id, id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
