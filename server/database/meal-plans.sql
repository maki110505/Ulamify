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
