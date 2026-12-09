/**
 * A stand-in for expo-speech in Jest: nothing is said out loud. `speak` keeps each line with its
 * options, and a line never finishes unless a test calls their `onDone` (or `onStopped`).
 */
import type { SpeechOptions } from 'expo-speech';

export const speak = jest.fn<void, [string, SpeechOptions?]>();
export const stop = jest.fn(async () => {});
export const isSpeakingAsync = jest.fn(async () => false);
export const getAvailableVoicesAsync = jest.fn(async () => []);
export const pause = jest.fn(async () => {});
export const resume = jest.fn(async () => {});
export const maxSpeechInputLength = Number.MAX_VALUE;
