/// <reference types="node" />
/**
 * Builds assets/exercises/, the drawings the exercise screens show, from Everkinetic's open data
 * (CC BY-SA 4.0). Only the drawings named in exercises.json are fetched. Run with
 * `npm run exercises:build`, then open scripts/exercises/.cache/review.html and check every match
 * by eye: a near-miss drawing teaches the wrong move, so set its `drawing` to null instead.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { colors } from '../src/constants/theme.ts';
import { CREDITS, drawingsModule, recolour, reviewPage, svgUrl } from './exercises/build.ts';

const ROOT = join(import.meta.dirname, '..');
const CACHE = join(import.meta.dirname, 'exercises', '.cache');
const OUT = join(ROOT, 'assets', 'exercises');
const MODULE = join(ROOT, 'src', 'features', 'workouts', 'content', 'drawings.ts');

type Exercise = { id: string; name: string; drawing: string | null; startsAtTension?: boolean };

async function fetchSvg(file: string) {
  const cached = join(CACHE, file);
  if (!existsSync(cached)) {
    const response = await fetch(svgUrl(file));
    if (!response.ok) throw new Error(`Download failed for ${file}: ${response.status}`);
    writeFileSync(cached, await response.text());
  }
  return readFileSync(cached, 'utf8');
}

async function main() {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const exercises: Exercise[] = JSON.parse(
    readFileSync(join(ROOT, 'src', 'features', 'workouts', 'content', 'exercises.json'), 'utf8'),
  );
  const drawn = exercises.filter((e): e is Exercise & { drawing: string } => e.drawing !== null);
  const ids = [...new Set(drawn.map((e) => e.drawing))];

  // Start from an empty folder, so a drawing dropped from exercises.json leaves no file behind.
  for (const file of readdirSync(OUT)) if (file.endsWith('.svg')) rmSync(join(OUT, file));

  for (const id of ids) {
    const [relaxation, tension] = await Promise.all([fetchSvg(`${id}-relaxation.svg`), fetchSvg(`${id}-tension.svg`)]);
    writeFileSync(join(OUT, `${id}-relaxation.svg`), recolour(relaxation, colors.text));
    writeFileSync(join(OUT, `${id}-tension.svg`), recolour(tension, colors.text));
  }
  writeFileSync(join(OUT, 'CREDITS.md'), CREDITS);
  writeFileSync(MODULE, drawingsModule(ids));
  writeFileSync(
    join(CACHE, 'review.html'),
    reviewPage(
      drawn.map((e) => ({
        exercise: e.name,
        drawing: e.drawing,
        start: join(OUT, `${e.drawing}-${e.startsAtTension ? 'tension' : 'relaxation'}.svg`),
        finish: join(OUT, `${e.drawing}-${e.startsAtTension ? 'relaxation' : 'tension'}.svg`),
      })),
    ),
  );
  console.log(`${ids.length} drawings for ${drawn.length} exercises. Review: ${join(CACHE, 'review.html')}`);
}

await main();
