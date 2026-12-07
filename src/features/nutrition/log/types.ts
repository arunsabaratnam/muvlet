export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type Nutrients = { calories: number; protein: number; carbs: number; fat: number };

/** One food in a logged meal, with its nutrients copied in so later edits elsewhere never change it. */
export type LogItem = {
  id: string;
  entryId: string;
  foodId: string | null;
  name: string;
  /** Grams eaten, when the food was weighed or picked by amount. Null for typed-in numbers. */
  grams: number | null;
  /** How the amount reads to people, e.g. "1 cup", when it isn't just grams. */
  amountLabel: string | null;
  /** Per 100 g, so a changed amount can be worked out again. Null for typed-in numbers. */
  per100g: Nutrients | null;
  nutrients: Nutrients;
  /** Grams of fruit and veg in this item; 80 g is one serving. */
  fruitVegGrams: number;
  /** Added to a saved meal this time only: not scaled by servings or portion. */
  extra: boolean;
};

/** A meal or snack someone logged. */
export type LogEntry = {
  id: string;
  /** Local date, YYYY-MM-DD. */
  day: string;
  slot: Slot;
  /** Local time, HH:MM. */
  time: string;
  name: string;
  photoUri: string | null;
  savedMealId: string | null;
  /** Servings of a saved meal; null for everything else. */
  servings: number | null;
  /** How much of it was eaten: 1, 0.75, 0.5 or 0.25. */
  portion: number;
  items: LogItem[];
};

export type NewItem = Omit<LogItem, 'id' | 'entryId'>;
export type NewEntry = Omit<LogEntry, 'id' | 'items'> & { items: NewItem[] };
