-- Read-only examples. Change the SET values to try another pantry or filter.
USE ulamify;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET @pantry = JSON_ARRAY('manok', 'bawang', 'garlic cloves');
SET @max_cost = NULL, @max_minutes = NULL, @category = NULL;

-- Matching compares distinct canonical ingredient IDs. An unknown ingredient
-- adds no match. An empty pantry browses all recipes. The API should perform
-- its existing Unicode NFKC normalization before binding the JSON array.
WITH input_names AS (
    SELECT DISTINCT LOWER(TRIM(REGEXP_REPLACE(p.name, '[[:space:]]+', ' '))) AS name
    FROM JSON_TABLE(@pantry, '$[*]' COLUMNS (name VARCHAR(100) PATH '$')) AS p
), pantry_ids AS (
    SELECT DISTINCT COALESCE(i.id, a.ingredient_id) AS id
    FROM input_names AS n
    LEFT JOIN ingredients AS i ON i.name = n.name
    LEFT JOIN ingredient_aliases AS a ON a.alias = n.name
), required_items AS (
    SELECT ri.recipe_id, ri.position_no, i.name, p.id IS NOT NULL AS is_matched
    FROM recipe_ingredients AS ri
    JOIN ingredients AS i ON i.id = ri.ingredient_id
    LEFT JOIN pantry_ids AS p ON p.id = ri.ingredient_id
), scores AS (
    SELECT recipe_id, SUM(is_matched) AS matched_count, COUNT(*) AS total_ingredients
    FROM required_items
    GROUP BY recipe_id
), missing_lists AS (
    SELECT recipe_id,
           JSON_ARRAYAGG(name) OVER (
               PARTITION BY recipe_id ORDER BY position_no
               ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
           ) AS missing,
           ROW_NUMBER() OVER (PARTITION BY recipe_id ORDER BY position_no) AS row_no
    FROM required_items
    WHERE is_matched = 0
)
SELECT r.id, r.title, s.matched_count, s.total_ingredients,
       ROUND(100 * s.matched_count / s.total_ingredients) AS match_percentage,
       COALESCE(m.missing, JSON_ARRAY()) AS missing
FROM scores AS s
JOIN recipes AS r ON r.id = s.recipe_id
JOIN recipe_ratings AS v ON v.recipe_id = r.id
LEFT JOIN missing_lists AS m ON m.recipe_id = r.id AND m.row_no = 1
WHERE (JSON_LENGTH(@pantry) = 0 OR s.matched_count > 0)
  AND (@max_cost IS NULL OR r.total_cost_php <= @max_cost)
  AND (@max_minutes IS NULL OR r.cooking_minutes <= @max_minutes)
  AND (@category IS NULL OR r.category = @category)
ORDER BY match_percentage DESC, v.average_rating DESC, r.id;

-- Rating summary for every recipe. The view in schema.sql compares the sum
-- to four times the count before rounding the display value.
SELECT r.id, r.title, ROUND(v.average_rating, 1) AS rating, v.rating_count, v.trusted
FROM recipes AS r JOIN recipe_ratings AS v ON v.recipe_id = r.id
ORDER BY r.title;

-- Top rated: retain the current dashboard minimum of five ratings.
SELECT r.id, r.title, v.average_rating, v.rating_count, v.trusted
FROM recipe_ratings AS v JOIN recipes AS r ON r.id = v.recipe_id
WHERE v.rating_count >= 5
ORDER BY v.average_rating DESC, v.rating_count DESC, r.id
LIMIT 3;

-- Recently added, with the cook's public name.
SELECT r.id, r.title, r.created_at, u.display_name AS posted_by
FROM recipes AS r JOIN users AS u ON u.id = r.author_id
ORDER BY r.created_at DESC, r.id LIMIT 3;

-- Count one search per event, one ingredient occurrence per event.
SELECT (SELECT COUNT(*) FROM recipes) AS recipe_count,
       (SELECT COUNT(*) FROM users) AS cook_count,
       (SELECT COUNT(*) FROM search_logs) AS search_count;

SELECT i.name, COUNT(*) AS search_count
FROM search_log_ingredients AS si JOIN ingredients AS i ON i.id = si.ingredient_id
GROUP BY i.id, i.name
ORDER BY search_count DESC, i.name LIMIT 5;

-- Affordable and quick picks. Set either limit to NULL to use just the other.
SET @max_cost = 100, @max_minutes = 30;
SELECT id, title, category, total_cost_php, cooking_minutes
FROM recipes
WHERE (@max_cost IS NULL OR total_cost_php <= @max_cost)
  AND (@max_minutes IS NULL OR cooking_minutes <= @max_minutes)
ORDER BY total_cost_php, cooking_minutes, id
LIMIT 6;
