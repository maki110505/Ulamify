const ingredient = (name, quantity) => ({name, quantity});
export const seedUsers = [
  {id: 'lola-nena', displayName: 'Lola Nena', location: 'Quezon City', bio: 'Family recipes, a little patience, and plenty of rice.'},
  {id: 'ana-reyes', displayName: 'Ana Reyes', location: 'Quezon City', bio: 'Simple meals, plenty of ginger, and recipes learned from my mother.'},
  {id: 'marco-santos', displayName: 'Marco Santos', location: 'Manila', bio: 'Small budgets, big comfort. Everyday food for everyone.'},
  {id: 'mika-cruz', displayName: 'Mika Cruz', location: 'Pasig', bio: 'Sharing a little comfort from our kitchen to yours.'},
  {id: 'ben-dela-cruz', displayName: 'Ben Dela Cruz', location: 'Iloilo', bio: 'There is always room for one more at the table.'},
];

export const seedRecipes = [
  {
    id: 'chicken-adobo', title: 'Chicken adobo', authorId: 'lola-nena', image: 'adobo', time: 45, cost: 180, servings: 4,
    description: 'Soy sauce, vinegar, garlic, and a little patience. The weeknight classic that tastes like home.',
    note: 'Let the vinegar cook before you stir. That’s the little bit of patience this dish asks for.',
    ingredients: [ingredient('chicken', '1 kg'), ingredient('soy sauce', '½ cup'), ingredient('vinegar', '⅓ cup'), ingredient('garlic', '6 cloves, crushed'), ingredient('bay leaves', '3 pieces'), ingredient('pepper', '1 tsp')],
    steps: [
      {title: 'Marinate the chicken', text: 'Combine chicken, soy sauce, and crushed garlic. Leave for 15 minutes in the refrigerator.'},
      {title: 'Build the flavor', text: 'Place the chicken and marinade in a pan. Add vinegar, bay leaves, and peppercorns. Bring to a boil without stirring.'},
      {title: 'Simmer until tender', text: 'Lower the heat. Add water as needed and simmer until the chicken is tender and cooked through.'},
      {title: 'Let it come together', text: 'Uncover and reduce the sauce to your liking. Taste, adjust, and serve with warm rice.'},
    ], ratingTotal: 614, ratingCount: 128, createdAt: '2026-11-06T08:00:00Z',
  },
  {
    id: 'chicken-tinola', title: 'Chicken tinola', authorId: 'ana-reyes', image: 'tinola', time: 35, cost: 160, servings: 4,
    description: 'A ginger-rich chicken broth with sayote and malunggay. A bowl of comfort for any day.',
    note: 'Sauté the ginger until fragrant before adding the chicken.',
    ingredients: [ingredient('chicken', '750 g'), ingredient('garlic', '4 cloves'), ingredient('onion', '1 piece'), ingredient('ginger', '1 thumb-sized piece'), ingredient('sayote', '2 pieces'), ingredient('malunggay', '1 cup')],
    steps: [{title: 'Start with the aromatics', text: 'Sauté garlic, onion, and sliced ginger in a little cooking oil.'}, {title: 'Add the chicken', text: 'Add the chicken and cook until the outside changes color. Pour in water to cover.'}, {title: 'Make the broth', text: 'Simmer until the chicken is tender and cooked through. Add sayote and cook until tender.'}, {title: 'Finish with greens', text: 'Stir in malunggay leaves, season to taste, and serve hot.'}],
    ratingTotal: 395, ratingCount: 84, createdAt: '2026-11-10T08:00:00Z',
  },
  {
    id: 'tortang-talong', title: 'Tortang talong', authorId: 'marco-santos', image: 'tortang-talong', time: 20, cost: 65, servings: 2,
    description: 'Smoky eggplant, a simple egg coating, and the kind of comfort that never needs much.', note: 'Keep the stem on so it is easier to dip and turn the eggplant.',
    ingredients: [ingredient('talong', '2 pieces'), ingredient('egg', '2 pieces'), ingredient('salt', '¼ tsp'), ingredient('pepper', 'A pinch')],
    steps: [{title: 'Char the eggplant', text: 'Grill the eggplants until tender and the skin is charred. Cool slightly and peel.'}, {title: 'Make the egg coating', text: 'Beat the eggs with salt and pepper. Flatten the peeled eggplants gently with a fork.'}, {title: 'Dip and fry', text: 'Dip each eggplant into the beaten egg. Fry in a lightly oiled pan, turning carefully, until the egg is set on both sides.'}, {title: 'Bring it to the table', text: 'Serve with warm rice and your favorite dipping sauce.'}],
    ratingTotal: 239, ratingCount: 52, createdAt: '2026-11-12T08:00:00Z',
  },
  {
    id: 'sinigang-na-hipon', title: 'Sinigang na hipon', authorId: 'mika-cruz', image: 'sinigang', time: 30, cost: 240, servings: 4,
    description: 'A tamarind-sour broth with shrimp and vegetables. From Mika’s kitchen to yours.', note: 'Add the shrimp near the end so they stay tender.',
    ingredients: [ingredient('shrimp', '500 g'), ingredient('tamarind', '40 g soup base'), ingredient('tomato', '2 pieces'), ingredient('onion', '1 piece'), ingredient('kangkong', '1 bunch'), ingredient('radish', '1 piece'), ingredient('sitaw', '1 cup'), ingredient('salt', 'To taste')],
    steps: [{title: 'Build the broth', text: 'Bring water, tomato, and onion to a simmer.'}, {title: 'Add the vegetables', text: 'Add radish and sitaw. Simmer until just tender.'}, {title: 'Cook the shrimp', text: 'Stir in the tamarind base and shrimp. Cook until the shrimp are opaque and cooked through.'}, {title: 'Finish the soup', text: 'Add kangkong, season to taste, and serve while hot.'}],
    ratingTotal: 470, ratingCount: 96, createdAt: '2026-11-08T08:00:00Z',
  },
  {
    id: 'pancit-guisado', title: 'Pancit guisado', authorId: 'ben-dela-cruz', image: 'pancit', time: 30, cost: 140, servings: 4,
    description: 'A generous plate of noodles and vegetables, made for sharing.', note: 'Have the vegetables sliced before you start cooking.',
    ingredients: [ingredient('bihon', '250 g'), ingredient('cabbage', '2 cups'), ingredient('carrot', '1 piece'), ingredient('soy sauce', '3 tbsp'), ingredient('garlic', '4 cloves')],
    steps: [{title: 'Prepare the noodles', text: 'Soften the noodles according to the package instructions, then drain.'}, {title: 'Sauté the vegetables', text: 'Sauté garlic in cooking oil. Add sliced carrots and cabbage and cook until just tender.'}, {title: 'Toss the noodles', text: 'Add the noodles, soy sauce, and a little water. Toss until the noodles are tender and evenly seasoned.'}, {title: 'Serve and share', text: 'Taste and adjust the seasoning. Transfer to a large serving plate.'}],
    ratingTotal: 185, ratingCount: 41, createdAt: '2026-11-11T08:00:00Z',
  },
];
