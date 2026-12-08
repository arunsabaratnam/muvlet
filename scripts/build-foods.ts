/// <reference types="node" />
/**
 * Builds assets/foods/foods-fdc-2024-2.db, the food database the app searches, from USDA
 * FoodData Central (public domain, CC0 1.0). Run with `npm run foods:build`.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { buildFoods, readFndds, readSrLegacy, writeFoodsDb, type Row, type Tables } from './foods/build.ts';
import { COMMON_FOODS } from './foods/common.ts';
import { parseCsv } from './foods/csv.ts';

const ROOT = join(import.meta.dirname, '..');
const CACHE = join(import.meta.dirname, 'foods', '.cache');
const OUT = join(ROOT, 'assets', 'foods', 'foods-fdc-2024-2.db');
const MAX_BYTES = 10 * 1024 * 1024;

const DATASETS = {
  fndds: {
    file: 'FoodData_Central_survey_food_csv_2024-10-31',
    sha256: '5ccc25ec2777a8982fbb61378a42f415316173eb11e48c9a8ba4cb19f5a4f29c',
  },
  sr: {
    file: 'FoodData_Central_sr_legacy_food_csv_2018-04',
    sha256: 'b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0',
  },
};

/** Downloads (once) and unzips a dataset, refusing a file that isn't the one this was built on. */
async function fetchDataset({ file, sha256 }: { file: string; sha256: string }) {
  const zip = join(CACHE, `${file}.zip`);
  if (!existsSync(zip)) {
    const response = await fetch(`https://fdc.nal.usda.gov/fdc-datasets/${file}.zip`);
    if (!response.ok) throw new Error(`Download failed for ${file}: ${response.status}`);
    writeFileSync(zip, Buffer.from(await response.arrayBuffer()));
  }
  const hash = createHash('sha256').update(readFileSync(zip)).digest('hex');
  if (hash !== sha256) throw new Error(`${file}.zip has sha256 ${hash}, expected ${sha256}`);
  execFileSync('unzip', ['-qo', zip, '-d', CACHE]);
  return join(CACHE, file);
}

function readTables(dir: string, keepIds?: (row: Row) => boolean): Tables {
  const read = (name: string, keep?: (row: Row) => boolean) =>
    parseCsv(readFileSync(join(dir, `${name}.csv`), 'utf8'), keep);
  return {
    food: read('food'),
    food_portion: read('food_portion', keepIds),
    food_nutrient: read('food_nutrient', keepIds),
  };
}

async function main() {
  mkdirSync(CACHE, { recursive: true });
  const fnddsDir = await fetchDataset(DATASETS.fndds);
  const srDir = await fetchDataset(DATASETS.sr);

  const fndds = readFndds(readTables(fnddsDir));
  const srKeep = new Set(COMMON_FOODS.filter((c) => c.source === 'sr').map((c) => c.description));
  // SR Legacy's nutrient file is large: keep only the rows of foods that can be chosen.
  const srFoods = parseCsv(readFileSync(join(srDir, 'food.csv'), 'utf8'));
  const srTables: Tables = { food: srFoods, food_portion: [], food_nutrient: [] };
  const srIds = new Set(readSrLegacy(srTables, srKeep).map((food) => food.id));
  const sr = readSrLegacy(
    { ...readTables(srDir, (row) => srIds.has(row.fdc_id)), food: srFoods },
    srKeep,
  );

  const foods = buildFoods(fndds, sr, COMMON_FOODS);
  mkdirSync(join(ROOT, 'assets', 'foods'), { recursive: true });
  rmSync(OUT, { force: true });
  const sqlite = new DatabaseSync(OUT);
  writeFoodsDb(sqlite, foods, {
    // Bump with every change to what's built, so phones replace their copy.
    version: 'fdc-2024-2',
    sources: `${DATASETS.fndds.file}, ${DATASETS.sr.file}`,
    license: 'USDA FoodData Central, public domain (CC0 1.0)',
  });
  sqlite.close();

  const bytes = statSync(OUT).size;
  const portions = foods.reduce((sum, food) => sum + food.portions.length, 0);
  console.log(
    `${foods.length} foods (${fndds.length} FNDDS, ${sr.length} SR), ${portions} portions, ` +
      `${(bytes / 1024 / 1024).toFixed(1)} MB → ${OUT}`,
  );
  if (bytes > MAX_BYTES) throw new Error('The food database is over 10 MB: too big to ship.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
