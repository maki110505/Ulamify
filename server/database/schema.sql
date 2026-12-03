-- Initial schema for MySQL 8.0.16 or newer. Run as the schema administrator.
-- Phase 2 creates this database. No existing data is removed by this script.
USE ulamify;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(60) NOT NULL UNIQUE,
    display_name VARCHAR(60) NOT NULL,
    -- Attribution-only seed authors have neither an email nor a login password.
    email VARCHAR(254) UNIQUE,
    password_hash VARCHAR(255),
    location VARCHAR(100) NOT NULL DEFAULT '',
    bio VARCHAR(500) NOT NULL DEFAULT '',
    role ENUM('user','admin') NOT NULL DEFAULT 'user',
    is_banned BOOLEAN NOT NULL DEFAULT FALSE,
    auth_version INT UNSIGNED NOT NULL DEFAULT 0,
    email_verification_required BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified_at TIMESTAMP(3) NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CHECK ((email IS NULL) = (password_hash IS NULL)),
    CHECK (is_banned IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS recipes (
    id VARCHAR(64) PRIMARY KEY,
    author_id VARCHAR(64) NOT NULL,
    title VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    note VARCHAR(500) NOT NULL DEFAULT '',
    regional_variation VARCHAR(500) NOT NULL DEFAULT '',
    serving_suggestion VARCHAR(500) NOT NULL DEFAULT '',
    image_alt VARCHAR(300) NOT NULL DEFAULT '',
    media_asset_id VARCHAR(64),
    image_key VARCHAR(64),
    servings SMALLINT UNSIGNED NOT NULL,
    cooking_minutes SMALLINT UNSIGNED NOT NULL,
    total_cost_php DECIMAL(8,2) NOT NULL,
    category VARCHAR(60) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CHECK (servings BETWEEN 1 AND 100),
    CHECK (cooking_minutes BETWEEN 1 AND 1440),
    CHECK (total_cost_php BETWEEN 0 AND 100000),
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_recipes_media FOREIGN KEY (media_asset_id) REFERENCES media_assets(id) ON DELETE RESTRICT,
    INDEX idx_recipes_recent (created_at, id),
    INDEX idx_recipes_title (title),
    INDEX idx_recipes_category (category),
    INDEX idx_recipes_cost (total_cost_php),
    INDEX idx_recipes_time (cooking_minutes)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ingredients (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ingredient_aliases (
    alias VARCHAR(100) PRIMARY KEY,
    ingredient_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recipe_ingredients (
    recipe_id VARCHAR(64) NOT NULL,
    ingredient_id INT UNSIGNED NOT NULL,
    position_no SMALLINT UNSIGNED NOT NULL,
    quantity VARCHAR(100) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (recipe_id, ingredient_id),
    UNIQUE (recipe_id, position_no),
    CHECK (position_no > 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recipe_steps (
    recipe_id VARCHAR(64) NOT NULL,
    step_no SMALLINT UNSIGNED NOT NULL,
    title VARCHAR(100) NOT NULL,
    instructions VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (recipe_id, step_no),
    CHECK (step_no > 0),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recipe_step_ingredients (
    recipe_id VARCHAR(64) NOT NULL,
    step_no SMALLINT UNSIGNED NOT NULL,
    ingredient_id INT UNSIGNED NOT NULL,
    quantity VARCHAR(100) NULL,
    PRIMARY KEY (recipe_id, step_no, ingredient_id),
    FOREIGN KEY (recipe_id, step_no) REFERENCES recipe_steps(recipe_id, step_no) ON DELETE CASCADE,
    FOREIGN KEY (recipe_id, ingredient_id) REFERENCES recipe_ingredients(recipe_id, ingredient_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
    id VARCHAR(64) PRIMARY KEY,
    recipe_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE (recipe_id, user_id),
    CHECK (rating BETWEEN 1 AND 5),
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS favorites (
    user_id VARCHAR(64) NOT NULL,
    recipe_id VARCHAR(64) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id, recipe_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS reports (
    id VARCHAR(64) PRIMARY KEY,
    reporter_id VARCHAR(64),
    -- Copy target type, original ID and excerpt on the server when the report is filed.
    -- These describe what was reported even after a moderator deletes the live row.
    target_type ENUM('recipe','review') NOT NULL,
    target_id VARCHAR(64) NOT NULL,
    target_excerpt VARCHAR(2000) NOT NULL,
    recipe_id VARCHAR(64),
    review_id VARCHAR(64),
    reason ENUM('Spam','Image ownership','Harassment','Other') NOT NULL,
    details VARCHAR(2000) NOT NULL DEFAULT '',
    status ENUM('open','dismissed','removed') NOT NULL DEFAULT 'open',
    moderator_id VARCHAR(64),
    moderator_note VARCHAR(1000) NOT NULL DEFAULT '',
    resolved_at TIMESTAMP(3) NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (moderator_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE SET NULL,
    FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE SET NULL,
    INDEX idx_reports_queue (status, created_at),
    INDEX idx_reports_target (target_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_decisions (
    id VARCHAR(64) PRIMARY KEY,
    action ENUM('dismissed','removed','banned','unbanned') NOT NULL,
    target_type ENUM('recipe','review','account') NOT NULL,
    target_id VARCHAR(64) NOT NULL,
    subject_user_id VARCHAR(64),
    moderator_id VARCHAR(64),
    moderator_name VARCHAR(60) NOT NULL,
    subject_label VARCHAR(2000) NOT NULL,
    recipe_title VARCHAR(100),
    reason VARCHAR(1000) NOT NULL,
    decided_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_decisions_recent (decided_at,id),
    INDEX idx_decisions_subject (subject_user_id,decided_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS search_logs (
    -- One ID per intentional search. Reusing it cannot create a second search.
    id CHAR(36) PRIMARY KEY,
    user_id VARCHAR(64),
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_search_recent (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS search_log_ingredients (
    search_id CHAR(36) NOT NULL,
    ingredient_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (search_id, ingredient_id),
    FOREIGN KEY (search_id) REFERENCES search_logs(id) ON DELETE CASCADE,
    FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- An exact integer comparison avoids rounding a borderline average up to Trusted.
CREATE OR REPLACE SQL SECURITY INVOKER VIEW recipe_ratings AS
SELECT r.id AS recipe_id, COUNT(v.id) AS rating_count,
       COALESCE(AVG(v.rating), 0) AS average_rating,
       COALESCE(COUNT(v.id) >= 5 AND SUM(v.rating) >= 4 * COUNT(v.id), 0) AS trusted
FROM recipes AS r
LEFT JOIN reviews AS v ON v.recipe_id = r.id
GROUP BY r.id;

-- Phase 5 additive migration. Run as the schema administrator.

CREATE TABLE IF NOT EXISTS sessions (
    sid_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    payload JSON NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_sessions_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS password_resets (
    user_id VARCHAR(64) PRIMARY KEY,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    auth_version INT UNSIGNED NOT NULL,
    destination ENUM('member','admin') NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_password_resets_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recipe_translations (
  recipe_id VARCHAR(64) PRIMARY KEY,
  original_language ENUM('en','fil') NOT NULL DEFAULT 'en',
  translated_language ENUM('en','fil') NOT NULL,
  content JSON NOT NULL,
  source_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional cooking preferences and first-signup setup.
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id VARCHAR(64) PRIMARY KEY,
  onboarding_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  status ENUM('pending','completed','skipped') NOT NULL DEFAULT 'pending',
  step_no TINYINT UNSIGNED NOT NULL DEFAULT 1,
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  draft JSON NOT NULL,
  preferences JSON NOT NULL,
  completed_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CHECK (step_no BETWEEN 1 AND 5),
  CHECK (onboarding_eligible IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Additive migration. Existing accounts and recipes are unchanged.
USE ulamify;
CREATE TABLE IF NOT EXISTS meal_plans (
  id CHAR(36) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  meal_date DATE NOT NULL,
  meal_slot ENUM('breakfast','lunch','dinner','snack') NOT NULL,
  recipe_id VARCHAR(64) NULL,
  recipe_title VARCHAR(160) NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY one_dish_per_slot (user_id, meal_date, meal_slot),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE SET NULL,
  CHECK (revision >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Email verification and password-reset codes.
CREATE TABLE IF NOT EXISTS email_challenges (
  id CHAR(36) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  purpose ENUM('verify','reset') NOT NULL,
  destination ENUM('member','admin') NOT NULL,
  code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  auth_version INT UNSIGNED NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  send_count TINYINT UNSIGNED NOT NULL DEFAULT 1,
  window_start BIGINT UNSIGNED NOT NULL,
  last_sent_at BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY one_email_challenge (user_id,purpose,destination),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_email_challenge_expiry (expires_at),
  CHECK (attempts <= 5),
  CHECK (send_count BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_delivery_budget (
  day DATE PRIMARY KEY,
  sends SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  CHECK (sends <= 250)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
