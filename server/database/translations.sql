USE ulamify;
CREATE TABLE IF NOT EXISTS recipe_translations (
  recipe_id VARCHAR(64) PRIMARY KEY,
  original_language ENUM('en','fil') NOT NULL DEFAULT 'en',
  translated_language ENUM('en','fil') NOT NULL,
  content JSON NOT NULL,
  source_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
