USE ulamify;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS media_assets (
    id VARCHAR(64) PRIMARY KEY,
    owner_id VARCHAR(64) NOT NULL,
    width INT UNSIGNED NOT NULL,
    height INT UNSIGNED NOT NULL,
    variants JSON NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_media_owner (owner_id,created_at),
    INDEX idx_media_expiry (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_variants (
    asset_id VARCHAR(64) NOT NULL,
    width INT UNSIGNED NOT NULL,
    format ENUM('webp','jpeg') NOT NULL,
    bytes MEDIUMBLOB NOT NULL,
    PRIMARY KEY (asset_id,width,format),
    FOREIGN KEY (asset_id) REFERENCES media_assets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @ulamify_sql = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='recipes' AND column_name='image_alt')=0,'ALTER TABLE recipes ADD COLUMN image_alt VARCHAR(300) NOT NULL DEFAULT ''''','SELECT 1');
PREPARE ulamify_statement FROM @ulamify_sql;
EXECUTE ulamify_statement;
DEALLOCATE PREPARE ulamify_statement;

SET @ulamify_sql = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='recipes' AND column_name='media_asset_id')=0,'ALTER TABLE recipes ADD COLUMN media_asset_id VARCHAR(64) NULL','SELECT 1');
PREPARE ulamify_statement FROM @ulamify_sql;
EXECUTE ulamify_statement;
DEALLOCATE PREPARE ulamify_statement;

SET @ulamify_sql = IF((SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name='recipes' AND constraint_name='fk_recipes_media')=0,'ALTER TABLE recipes ADD CONSTRAINT fk_recipes_media FOREIGN KEY (media_asset_id) REFERENCES media_assets(id) ON DELETE RESTRICT','SELECT 1');
PREPARE ulamify_statement FROM @ulamify_sql;
EXECUTE ulamify_statement;
DEALLOCATE PREPARE ulamify_statement;

