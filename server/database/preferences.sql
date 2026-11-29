-- Additive migration. Run with the schema administrator; no existing users are enrolled.
USE ulamify;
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
