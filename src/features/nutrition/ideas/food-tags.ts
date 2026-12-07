import type { Avoid } from '../settings';

/** How plant-based a food or dish is, least to most. */
export type Kind = 'meat' | 'fish' | 'vegetarian' | 'vegan';

export type FoodTag = {
  kind: Kind;
  /** What people can choose to avoid that this food holds. */
  contains?: Avoid[];
  /** Pork or alcohol. */
  notHalal?: true;
};

export type FoodTags = Record<string, FoodTag>;

/**
 * Every food a recipe or Quick protein uses, by its food database id, tagged once here so a
 * recipe's diet and what it contains always follow its ingredients. Watch the hidden ones: soy
 * sauce has wheat, granola and oats count as gluten, peanut butter counts as nuts, honey isn't vegan.
 */
export const FOOD_TAGS: FoodTags = {
  // Meat
  '2705956': { kind: 'meat' }, // Chicken breast, roasted
  '171077': { kind: 'meat' }, // Chicken breast, raw
  '171505': { kind: 'meat' }, // Turkey, Ground, raw
  // Fish
  '175167': { kind: 'fish' }, // Salmon, raw
  '2706311': { kind: 'fish' }, // Fish, tuna, canned
  '2706363': { kind: 'fish', contains: ['Shellfish'] }, // Shrimp, cooked
  // Vegetarian
  '2705422': { kind: 'vegetarian', contains: ['Dairy'] }, // Greek yogurt, plain
  '2705709': { kind: 'vegetarian', contains: ['Dairy'] }, // Cheddar cheese
  '2705714': { kind: 'vegetarian', contains: ['Dairy'] }, // Cheese, Feta
  '2705747': { kind: 'vegetarian', contains: ['Dairy'] }, // Cheese, cottage
  '2705760': { kind: 'vegetarian', contains: ['Dairy'] }, // Cream cheese, regular, plain
  '2707154': { kind: 'vegetarian', contains: ['Eggs'] }, // Egg, boiled
  '2707156': { kind: 'vegetarian', contains: ['Eggs'] }, // Egg, fried
  '2707205': { kind: 'vegetarian', contains: ['Eggs'] }, // Eggs, scrambled
  '2710281': { kind: 'vegetarian' }, // Honey
  // Vegan
  '172448': { kind: 'vegan', contains: ['Soy'] }, // Tofu, firm
  '2707436': { kind: 'vegan', contains: ['Soy'] }, // Edamame, cooked
  '2707442': { kind: 'vegan', contains: ['Soy', 'Gluten'] }, // Soy sauce
  '2707537': { kind: 'vegan', contains: ['Nuts'] }, // Peanut butter
  '2707489': { kind: 'vegan', contains: ['Nuts'] }, // Almonds
  '2708461': { kind: 'vegan', contains: ['Gluten', 'Nuts'] }, // Cereal, granola
  '2708381': { kind: 'vegan', contains: ['Gluten'] }, // Oatmeal, made with water
  '2707709': { kind: 'vegan', contains: ['Gluten'] }, // Whole-wheat bread
  '2707684': { kind: 'vegan', contains: ['Gluten'] }, // Bagel
  '2707824': { kind: 'vegan', contains: ['Gluten'] }, // Tortilla, flour
  '2707616': { kind: 'vegan', contains: ['Gluten'] }, // Bread, pita
  '2707408': { kind: 'vegan', contains: ['Gluten'] }, // Falafel
  '2708357': { kind: 'vegan', contains: ['Gluten'] }, // Pasta, cooked
  '2707402': { kind: 'vegan' }, // Hummus, plain
  '2707416': { kind: 'vegan' }, // Chickpeas
  '2707425': { kind: 'vegan' }, // Lentils, cooked
  '2707383': { kind: 'vegan' }, // Kidney beans
  '2707363': { kind: 'vegan' }, // Black beans
  '2708408': { kind: 'vegan' }, // White rice, cooked
  '2708356': { kind: 'vegan' }, // Rice noodles, cooked
  '2710186': { kind: 'vegan' }, // Olive oil
  '2710190': { kind: 'vegan' }, // Sesame oil
  '2709736': { kind: 'vegan' }, // Salsa
  '2709745': { kind: 'vegan' }, // Spaghetti sauce
  '2709181': { kind: 'vegan' }, // Lemon juice
  '2709275': { kind: 'vegan' }, // Blueberries
  '2709283': { kind: 'vegan' }, // Strawberries
  '2709224': { kind: 'vegan' }, // Banana
  '2709215': { kind: 'vegan' }, // Apple
  '2709260': { kind: 'vegan' }, // Pineapple, raw
  '2709223': { kind: 'vegan' }, // Avocado
  '2709719': { kind: 'vegan' }, // Tomato, raw
  '2709784': { kind: 'vegan' }, // Cucumber
  '2709614': { kind: 'vegan' }, // Spinach, raw
  '2709643': { kind: 'vegan' }, // Broccoli, raw
  '2709660': { kind: 'vegan' }, // Carrot, raw
  '2709795': { kind: 'vegan' }, // Onions, raw
  '2709799': { kind: 'vegan' }, // Peppers, raw
  '2709789': { kind: 'vegan' }, // Lettuce
  '2709792': { kind: 'vegan' }, // Mixed salad greens, raw
  '2709793': { kind: 'vegan' }, // Mushrooms, raw
  '2709699': { kind: 'vegan' }, // Sweet potato, baked
  '2710035': { kind: 'vegan' }, // Asian stir fry vegetables, cooked
};
