import type { Equipment, Place, Program } from '../content/types';
import type { FitFacts } from '../domain/fit';

const PLACE: Record<Place, string> = { gym: 'Gym', 'home-dumbbells': 'Dumbbells', 'home-none': 'No equipment' };

const KIT: Partial<Record<Equipment, string>> = {
  cable: 'cables',
  'incline-bench': 'incline bench',
  machine: 'machines',
  'pullup-bar': 'pull-up bar',
};

/** "Gym", "Dumbbells" or "No equipment". */
export const placeLabel = (place: Place) => PLACE[place];

/** "2–3 days" or "3 days". */
export function daysLabel(days: number[]) {
  const low = Math.min(...days);
  const high = Math.max(...days);
  return low === high ? `${low} days` : `${low}–${high} days`;
}

/** "30–45 min" or "45 min". */
export const minutesLabel = ([low, high]: [number, number]) => (low === high ? `${low} min` : `${low}–${high} min`);

/** The one fact worth a chip: once a week per muscle, the kit it needs, or that it needs none. */
export function factChip(program: Program, facts: FitFacts): string | null {
  if (facts.oncePerWeek) return 'Each muscle once a week';
  if (facts.needs.length) return `Needs: ${facts.needs.map((item) => KIT[item] ?? item).join(', ')}`;
  if (program.fit.place === 'home-none') return 'Needs: nothing';
  return null;
}
