import { workoutChipColors } from '@/constants/theme';

import type { Kind } from './moves/types';
import { formCheckColors } from './palette';

/** Each kind's chip colours: the workout kinds' own, and Core's from the Form check palette. */
export const KIND_COLORS: Record<Kind, { wash: string; ink: string }> = {
  ...workoutChipColors,
  core: formCheckColors.core,
};

/** Each kind's name, in the order the library lists them. */
export const KIND_LABELS: Record<Kind, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', stretch: 'Stretch' };
