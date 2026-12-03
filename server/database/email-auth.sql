-- Additive email-code storage. Apply with the schema administrator, never the app account.
ALTER TABLE users ADD COLUMN email_verification_required BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMP(3) NULL;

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
