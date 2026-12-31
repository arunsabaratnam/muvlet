import { parseContent } from './content';
import config from './config.json';
import exercises from './exercises.json';
import programs from './programs.json';

/** Bumped whenever the content files change, so saved plans can tell which version built them. */
export const CONTENT_VERSION = 1;

/** The workout content, checked once when the app starts. Every screen and rule reads this. */
export const content = parseContent({ version: CONTENT_VERSION, exercises, programs, config, redirects: {} });
