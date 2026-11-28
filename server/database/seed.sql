-- One-time starter data. Run with the same schema administrator as schema.sql.
-- Stable IDs preserve public URLs. No passwords, historical rating totals or fake reviews.
USE ulamify;
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+00:00';

-- The handler rolls back the entire seed on any conflict, including accidental reruns.
-- A failed CALL in batch mode can leave this script's temporary routine behind.
DROP PROCEDURE IF EXISTS ulamify_seed_phase3;
DELIMITER //
CREATE PROCEDURE ulamify_seed_phase3()
SQL SECURITY INVOKER
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;
    START TRANSACTION;

    INSERT INTO users (id, username, display_name, location, bio)
    VALUES
        ('lola-nena', 'lola-nena', 'Lola Nena', 'Quezon City', 'Family recipes, a little patience, and plenty of rice.'),
        ('ana-reyes', 'ana-reyes', 'Ana Reyes', 'Quezon City', 'Simple meals, plenty of ginger, and recipes learned from my mother.'),
        ('marco-santos', 'marco-santos', 'Marco Santos', 'Manila', 'Small budgets, big comfort. Everyday food for everyone.'),
        ('mika-cruz', 'mika-cruz', 'Mika Cruz', 'Pasig', 'Sharing a little comfort from our kitchen to yours.'),
        ('ben-dela-cruz', 'ben-dela-cruz', 'Ben Dela Cruz', 'Iloilo', 'There is always room for one more at the table.');

    INSERT INTO ingredients (name)
    VALUES
        ('bay leaves'),
        ('beef sirloin'),
        ('bihon'),
        ('cabbage'),
        ('calamansi juice'),
        ('carrot'),
        ('chicken'),
        ('coconut milk'),
        ('cooking oil'),
        ('egg'),
        ('fish sauce'),
        ('garlic'),
        ('ginger'),
        ('ground pork'),
        ('kangkong'),
        ('malunggay'),
        ('misua'),
        ('mung beans'),
        ('okra'),
        ('onion'),
        ('patola'),
        ('pepper'),
        ('potato'),
        ('radish'),
        ('rice'),
        ('salt'),
        ('sayote'),
        ('shrimp'),
        ('shrimp paste'),
        ('sitaw'),
        ('soy sauce'),
        ('squash'),
        ('talong'),
        ('tamarind'),
        ('tomato'),
        ('vinegar'),
        ('water');

    INSERT INTO ingredient_aliases (alias, ingredient_id)
    SELECT a.alias_name, i.id
    FROM JSON_TABLE(
        '[["itlog","egg"],["eggs","egg"],["bawang","garlic"],["garlic cloves","garlic"],["sibuyas","onion"],["kamatis","tomato"],["eggplant","talong"],["luya","ginger"],["manok","chicken"],["toyo","soy sauce"],["suka","vinegar"],["bay leaf","bay leaves"],["paminta","pepper"],["peppercorns","pepper"],["asin","salt"],["hipon","shrimp"],["sampalok","tamarind"],["carrots","carrot"],["cane vinegar","vinegar"],["kalabasa","squash"],["gata","coconut milk"],["monggo","mung beans"],["patis","fish sauce"]]',
        '$[*]' COLUMNS (alias_name VARCHAR(100) PATH '$[0]', canonical VARCHAR(100) PATH '$[1]')
    ) AS a
    JOIN ingredients AS i ON i.name = a.canonical;

-- Add display-label aliases without replacing existing mappings. No DDL privileges required.
INSERT IGNORE INTO ingredient_aliases (alias, ingredient_id)
SELECT display_names.alias_name, ingredients.id
FROM (
SELECT 'dahon ng laurel' AS alias_name, 'bay leaves' AS canonical_name
UNION ALL SELECT 'sirloin ng baka', 'beef sirloin'
UNION ALL SELECT 'rice vermicelli', 'bihon'
UNION ALL SELECT 'repolyo', 'cabbage'
UNION ALL SELECT 'katas ng kalamansi', 'calamansi juice'
UNION ALL SELECT 'karot', 'carrot'
UNION ALL SELECT 'manok', 'chicken'
UNION ALL SELECT 'gata', 'coconut milk'
UNION ALL SELECT 'mantika', 'cooking oil'
UNION ALL SELECT 'itlog', 'egg'
UNION ALL SELECT 'patis', 'fish sauce'
UNION ALL SELECT 'bawang', 'garlic'
UNION ALL SELECT 'luya', 'ginger'
UNION ALL SELECT 'giniling na baboy', 'ground pork'
UNION ALL SELECT 'water spinach', 'kangkong'
UNION ALL SELECT 'moringa leaves', 'malunggay'
UNION ALL SELECT 'wheat vermicelli', 'misua'
UNION ALL SELECT 'monggo', 'mung beans'
UNION ALL SELECT 'sibuyas', 'onion'
UNION ALL SELECT 'sponge gourd', 'patola'
UNION ALL SELECT 'paminta', 'pepper'
UNION ALL SELECT 'patatas', 'potato'
UNION ALL SELECT 'labanos', 'radish'
UNION ALL SELECT 'bigas', 'rice'
UNION ALL SELECT 'asin', 'salt'
UNION ALL SELECT 'chayote', 'sayote'
UNION ALL SELECT 'hipon', 'shrimp'
UNION ALL SELECT 'bagoong alamang', 'shrimp paste'
UNION ALL SELECT 'yardlong beans', 'sitaw'
UNION ALL SELECT 'toyo', 'soy sauce'
UNION ALL SELECT 'kalabasa', 'squash'
UNION ALL SELECT 'eggplant', 'talong'
UNION ALL SELECT 'sampalok', 'tamarind'
UNION ALL SELECT 'kamatis', 'tomato'
UNION ALL SELECT 'suka', 'vinegar'
UNION ALL SELECT 'tubig', 'water'
) AS display_names
JOIN ingredients ON ingredients.name = display_names.canonical_name;

    INSERT INTO recipes (id, title, author_id, category, cooking_minutes, total_cost_php, servings, description, note, image_key, created_at)
    VALUES
        ('chicken-adobo', 'Chicken adobo', 'lola-nena', 'Chicken', 45, 180, 4, 'Soy sauce, vinegar, garlic, and a little patience. The weeknight classic that tastes like home.', 'Let the vinegar cook before you stir. That’s the little bit of patience this dish asks for.', 'adobo', '2026-11-06 08:00:00'),
        ('chicken-tinola', 'Chicken tinola', 'ana-reyes', 'Chicken', 35, 160, 4, 'A ginger-rich chicken broth with sayote and malunggay. A bowl of comfort for any day.', 'Sauté the ginger until fragrant before adding the chicken.', 'tinola', '2026-11-10 08:00:00'),
        ('tortang-talong', 'Tortang talong', 'marco-santos', 'Vegetables', 20, 65, 2, 'Smoky eggplant, a simple egg coating, and the kind of comfort that never needs much.', 'Keep the stem on so it is easier to dip and turn the eggplant.', 'tortang-talong', '2026-11-12 08:00:00'),
        ('sinigang-na-hipon', 'Sinigang na hipon', 'mika-cruz', 'Seafood', 30, 240, 4, 'A tamarind-sour broth with shrimp and vegetables. From Mika’s kitchen to yours.', 'Add the shrimp near the end so they stay tender.', 'sinigang', '2026-11-08 08:00:00'),
        ('pancit-guisado', 'Pancit guisado', 'ben-dela-cruz', 'Noodles', 30, 140, 4, 'A generous plate of noodles and vegetables, made for sharing.', 'Have the vegetables sliced before you start cooking.', 'pancit', '2026-11-11 08:00:00'),
        ('ginisang-monggo', 'Ginisang monggo', 'ana-reyes', 'Vegetables', 60, 80, 4, 'Tender mung beans simmered with tomato and leafy greens.', '', NULL, '2026-11-01 08:00:00'),
        ('adobong-kangkong', 'Adobong kangkong', 'marco-santos', 'Vegetables', 15, 55, 2, 'Water spinach in a quick garlic, vinegar and soy sauce dressing.', '', NULL, '2026-11-01 08:00:00'),
        ('ginisang-sayote', 'Ginisang sayote', 'ana-reyes', 'Vegetables', 20, 55, 3, 'A simple sauté of sliced sayote, tomato and onion.', '', NULL, '2026-11-01 08:00:00'),
        ('tortang-giniling', 'Tortang giniling', 'mika-cruz', 'Pork', 30, 150, 4, 'Pan-fried egg patties with savory ground pork and diced potato.', '', NULL, '2026-11-01 08:00:00'),
        ('pinakbet', 'Pinakbet', 'ben-dela-cruz', 'Vegetables', 35, 135, 4, 'Mixed vegetables simmered with bagoong and tomato.', '', NULL, '2026-11-01 08:00:00'),
        ('ginataang-kalabasa', 'Ginataang kalabasa', 'lola-nena', 'Vegetables', 30, 115, 4, 'Squash and yardlong beans simmered in coconut milk.', '', NULL, '2026-11-01 08:00:00'),
        ('arroz-caldo', 'Arroz caldo', 'ana-reyes', 'Chicken', 55, 175, 4, 'A soft chicken and rice porridge scented with ginger.', '', NULL, '2026-11-01 08:00:00'),
        ('bistek-tagalog', 'Bistek Tagalog', 'mika-cruz', 'Beef', 45, 285, 4, 'Thin beef slices with calamansi, soy sauce and onion rings.', '', NULL, '2026-11-01 08:00:00'),
        ('ensaladang-talong', 'Ensaladang talong', 'marco-santos', 'Vegetables', 25, 65, 3, 'Smoky grilled eggplant tossed with tomato, onion and vinegar.', '', NULL, '2026-11-01 08:00:00'),
        ('misua-patola', 'Misua with patola', 'ben-dela-cruz', 'Noodles', 25, 95, 4, 'A light noodle soup with soft patola and ground pork.', '', NULL, '2026-11-01 08:00:00');

    -- Resolve generated ingredient IDs by name. Preserve the author's listing order.
    INSERT INTO recipe_ingredients (recipe_id, ingredient_id, position_no, quantity)
    SELECT s.recipe_id, i.id, s.position_no, s.quantity
    FROM JSON_TABLE(
        '[
          ["chicken-adobo",[["chicken","1 kg"],["soy sauce","½ cup"],["vinegar","⅓ cup"],["garlic","6 cloves, crushed"],["bay leaves","3 pieces"],["pepper","1 tsp"]]],
          ["chicken-tinola",[["chicken","750 g"],["garlic","4 cloves"],["onion","1 piece"],["ginger","1 thumb-sized piece"],["sayote","2 pieces"],["malunggay","1 cup"]]],
          ["tortang-talong",[["talong","2 pieces"],["egg","2 pieces"],["salt","¼ tsp"],["pepper","A pinch"]]],
          ["sinigang-na-hipon",[["shrimp","500 g"],["tamarind","40 g soup base"],["tomato","2 pieces"],["onion","1 piece"],["kangkong","1 bunch"],["radish","1 piece"],["sitaw","1 cup"],["salt","To taste"]]],
          ["pancit-guisado",[["bihon","250 g"],["cabbage","2 cups"],["carrot","1 piece"],["soy sauce","3 tbsp"],["garlic","4 cloves"]]],
          ["ginisang-monggo",[["mung beans","1 cup"],["water","5 cups"],["cooking oil","1 tbsp"],["garlic","3 cloves"],["onion","1 small"],["tomato","2 pieces"],["malunggay","1 cup"],["salt","To taste"]]],
          ["adobong-kangkong",[["kangkong","2 bunches"],["garlic","4 cloves"],["soy sauce","2 tbsp"],["vinegar","1 tbsp"],["cooking oil","1 tbsp"]]],
          ["ginisang-sayote",[["sayote","2 pieces"],["tomato","1 piece"],["onion","1 small"],["garlic","3 cloves"],["cooking oil","1 tbsp"],["water","¼ cup"],["salt","To taste"]]],
          ["tortang-giniling",[["ground pork","250 g"],["egg","4 pieces"],["potato","1 small"],["onion","1 small"],["garlic","2 cloves"],["cooking oil","2 tbsp"],["salt","To taste"]]],
          ["pinakbet",[["talong","1 piece"],["squash","2 cups, cubed"],["sitaw","1 cup"],["okra","6 pods"],["tomato","2 pieces"],["onion","1 piece"],["garlic","3 cloves"],["shrimp paste","1 tbsp"],["water","½ cup"],["cooking oil","1 tbsp"]]],
          ["ginataang-kalabasa",[["squash","500 g"],["sitaw","1 cup"],["coconut milk","2 cups"],["garlic","3 cloves"],["onion","1 small"],["ginger","1 thumb-sized piece"],["salt","To taste"]]],
          ["arroz-caldo",[["chicken","400 g, small pieces"],["rice","1 cup"],["ginger","2 thumb-sized pieces"],["garlic","4 cloves"],["onion","1 small"],["water","7 cups"],["fish sauce","1 tbsp"],["cooking oil","1 tbsp"]]],
          ["bistek-tagalog",[["beef sirloin","400 g, thinly sliced"],["calamansi juice","3 tbsp"],["soy sauce","¼ cup"],["onion","2 large"],["pepper","½ tsp"],["water","½ cup"],["cooking oil","2 tbsp"]]],
          ["ensaladang-talong",[["talong","3 pieces"],["tomato","2 pieces"],["onion","1 small"],["vinegar","2 tbsp"],["salt","To taste"]]],
          ["misua-patola",[["misua","80 g"],["patola","1 piece"],["ground pork","100 g"],["garlic","3 cloves"],["onion","1 small"],["water","5 cups"],["fish sauce","1 tbsp"],["cooking oil","1 tbsp"]]]
        ]',
        '$[*]' COLUMNS (
            recipe_id VARCHAR(64) PATH '$[0]',
            NESTED PATH '$[1][*]' COLUMNS (
                position_no FOR ORDINALITY,
                name VARCHAR(100) PATH '$[0]',
                quantity VARCHAR(100) PATH '$[1]'
            )
        )
    ) AS s
    JOIN ingredients AS i ON i.name = s.name;

    INSERT INTO recipe_steps (recipe_id, step_no, title, instructions)
    VALUES
        ('chicken-adobo', 1, 'Marinate the chicken', 'Combine chicken, soy sauce, and crushed garlic. Leave for 15 minutes in the refrigerator.'),
        ('chicken-adobo', 2, 'Build the flavor', 'Place the chicken and marinade in a pan. Add vinegar, bay leaves, and peppercorns. Bring to a boil without stirring.'),
        ('chicken-adobo', 3, 'Simmer until tender', 'Lower the heat. Add water as needed and simmer until the chicken is tender and cooked through.'),
        ('chicken-adobo', 4, 'Let it come together', 'Uncover and reduce the sauce to your liking. Taste, adjust, and serve with warm rice.'),
        ('chicken-tinola', 1, 'Start with the aromatics', 'Sauté garlic, onion, and sliced ginger in a little cooking oil.'),
        ('chicken-tinola', 2, 'Add the chicken', 'Add the chicken and cook until the outside changes color. Pour in water to cover.'),
        ('chicken-tinola', 3, 'Make the broth', 'Simmer until the chicken is tender and cooked through. Add sayote and cook until tender.'),
        ('chicken-tinola', 4, 'Finish with greens', 'Stir in malunggay leaves, season to taste, and serve hot.'),
        ('tortang-talong', 1, 'Char the eggplant', 'Grill the eggplants until tender and the skin is charred. Cool slightly and peel.'),
        ('tortang-talong', 2, 'Make the egg coating', 'Beat the eggs with salt and pepper. Flatten the peeled eggplants gently with a fork.'),
        ('tortang-talong', 3, 'Dip and fry', 'Dip each eggplant into the beaten egg. Fry in a lightly oiled pan, turning carefully, until the egg is set on both sides.'),
        ('tortang-talong', 4, 'Bring it to the table', 'Serve with warm rice and your favorite dipping sauce.'),
        ('sinigang-na-hipon', 1, 'Build the broth', 'Bring water, tomato, and onion to a simmer.'),
        ('sinigang-na-hipon', 2, 'Add the vegetables', 'Add radish and sitaw. Simmer until just tender.'),
        ('sinigang-na-hipon', 3, 'Cook the shrimp', 'Stir in the tamarind base and shrimp. Cook until the shrimp are opaque and cooked through.'),
        ('sinigang-na-hipon', 4, 'Finish the soup', 'Add kangkong, season to taste, and serve while hot.'),
        ('pancit-guisado', 1, 'Prepare the noodles', 'Soften the noodles according to the package instructions, then drain.'),
        ('pancit-guisado', 2, 'Sauté the vegetables', 'Sauté garlic in cooking oil. Add sliced carrots and cabbage and cook until just tender.'),
        ('pancit-guisado', 3, 'Toss the noodles', 'Add the noodles, soy sauce, and a little water. Toss until the noodles are tender and evenly seasoned.'),
        ('pancit-guisado', 4, 'Serve and share', 'Taste and adjust the seasoning. Transfer to a large serving plate.'),
        ('ginisang-monggo', 1, 'Simmer the beans', 'Rinse the mung beans and simmer them in water until tender, topping up the pot as needed.'),
        ('ginisang-monggo', 2, 'Sauté and combine', 'Soften chopped garlic, onion and tomatoes in oil. Stir into the beans and simmer until creamy.'),
        ('ginisang-monggo', 3, 'Finish with greens', 'Add malunggay and salt. Cook briefly until the leaves soften.'),
        ('adobong-kangkong', 1, 'Prepare the greens', 'Rinse the kangkong and separate the tender stems from the leaves.'),
        ('adobong-kangkong', 2, 'Cook the adobo', 'Sauté garlic in oil. Add the stems, soy sauce and vinegar and bring to a simmer. Fold in the leaves and toss until just wilted.'),
        ('ginisang-sayote', 1, 'Slice the sayote', 'Peel the sayote, remove the seeds and slice into thin strips.'),
        ('ginisang-sayote', 2, 'Sauté and steam', 'Soften garlic, onion and tomato in oil. Add sayote and water, cover and cook until just tender. Season with salt.'),
        ('tortang-giniling', 1, 'Cook the filling', 'Soften chopped garlic and onion in oil. Add ground pork and finely diced potato and cook until the pork is cooked through and the potato is tender.'),
        ('tortang-giniling', 2, 'Fry the patties', 'Cool the filling slightly and mix with beaten eggs and salt. Spoon small rounds into a lightly oiled pan. Turn and cook until set throughout.'),
        ('pinakbet', 1, 'Start the broth', 'Soften garlic, onion and tomatoes in oil. Stir in shrimp paste and water.'),
        ('pinakbet', 2, 'Layer the vegetables', 'Add squash and simmer, covered, until nearly tender. Add eggplant, sitaw and okra. Cover and cook until the vegetables are tender.'),
        ('ginataang-kalabasa', 1, 'Build the coconut broth', 'Simmer sliced ginger, chopped onion and garlic in coconut milk over low heat, stirring occasionally.'),
        ('ginataang-kalabasa', 2, 'Cook the vegetables', 'Add cubed squash and simmer until nearly tender. Add sitaw, cook until tender, then season with salt.'),
        ('arroz-caldo', 1, 'Sauté the aromatics', 'Heat oil and soften garlic, onion and ginger. Add chicken and stir to coat.'),
        ('arroz-caldo', 2, 'Simmer the rice', 'Add rinsed rice, fish sauce and water. Simmer gently, stirring often, until the chicken is cooked through and the rice breaks down into a porridge.'),
        ('bistek-tagalog', 1, 'Season the beef', 'Combine beef, calamansi juice, soy sauce and pepper. Keep chilled while slicing the onions into rings.'),
        ('bistek-tagalog', 2, 'Sear and simmer', 'Sear the drained beef in oil in batches. Add the marinade and water, bring to a boil, then simmer until tender.'),
        ('bistek-tagalog', 3, 'Finish with onions', 'Add the onion rings and cook briefly until softened.'),
        ('ensaladang-talong', 1, 'Grill the eggplant', 'Grill whole eggplants, turning often, until the skins char and the flesh is soft. Cool, peel and chop.'),
        ('ensaladang-talong', 2, 'Dress the salad', 'Dice the tomatoes and onion. Toss with eggplant, vinegar and salt and serve.'),
        ('misua-patola', 1, 'Build the soup', 'Soften garlic and onion in oil. Brown the ground pork, add water and fish sauce and simmer until the pork is cooked through.'),
        ('misua-patola', 2, 'Add gourd and noodles', 'Peel and slice the patola. Simmer the slices until tender, add misua and cook briefly until the noodles soften. Serve immediately.');

    COMMIT;
END//
DELIMITER ;

CALL ulamify_seed_phase3();
DROP PROCEDURE ulamify_seed_phase3;
