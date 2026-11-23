USE ulamify;

CREATE TABLE IF NOT EXISTS saved_collections (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    name VARCHAR(60) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY uq_saved_collection_name (user_id, name),
    UNIQUE KEY uq_saved_collection_owner (user_id, id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS saved_collection_recipes (
    user_id VARCHAR(64) NOT NULL,
    collection_id VARCHAR(64) NOT NULL,
    recipe_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id, collection_id, recipe_id),
    INDEX idx_saved_collection_recipe (user_id, recipe_id),
    -- Both foreign keys carry user_id: membership cannot cross accounts or outlive a favorite.
    FOREIGN KEY (user_id, collection_id) REFERENCES saved_collections(user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (user_id, recipe_id) REFERENCES favorites(user_id, recipe_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
