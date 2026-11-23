USE ulamify;

-- References are scoped to the same recipe; removing a step or ingredient removes its links.
CREATE TABLE IF NOT EXISTS recipe_step_ingredients (
    recipe_id VARCHAR(64) NOT NULL,
    step_no SMALLINT UNSIGNED NOT NULL,
    ingredient_id INT UNSIGNED NOT NULL,
    quantity VARCHAR(100) NULL,
    PRIMARY KEY (recipe_id, step_no, ingredient_id),
    FOREIGN KEY (recipe_id, step_no) REFERENCES recipe_steps(recipe_id, step_no) ON DELETE CASCADE,
    FOREIGN KEY (recipe_id, ingredient_id) REFERENCES recipe_ingredients(recipe_id, ingredient_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
