-- Additive, repeatable migration for MySQL 8. Existing recipes receive empty optional fields.
USE ulamify;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @ulamify_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='recipes' AND column_name='regional_variation') = 0,
  'ALTER TABLE recipes ADD COLUMN regional_variation VARCHAR(500) NOT NULL DEFAULT ''''',
  'SELECT 1'
);
PREPARE ulamify_statement FROM @ulamify_sql;
EXECUTE ulamify_statement;
DEALLOCATE PREPARE ulamify_statement;

SET @ulamify_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='recipes' AND column_name='serving_suggestion') = 0,
  'ALTER TABLE recipes ADD COLUMN serving_suggestion VARCHAR(500) NOT NULL DEFAULT ''''',
  'SELECT 1'
);
PREPARE ulamify_statement FROM @ulamify_sql;
EXECUTE ulamify_statement;
DEALLOCATE PREPARE ulamify_statement;

