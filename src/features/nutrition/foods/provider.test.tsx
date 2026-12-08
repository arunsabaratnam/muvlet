import { render, screen } from '@testing-library/react-native';
import { importDatabaseFromAssetAsync, openDatabaseAsync } from 'expo-sqlite';
import { Directory, File, Paths } from 'expo-file-system';
import { Text } from 'react-native';

import { useFoodsDb } from './context';
import { FOODS_VERSION, FoodsProvider } from './provider';

jest.mock('../../../../assets/foods/foods-fdc-2024-2.db', () => 1);
jest.mock('expo-sqlite', () => ({
  importDatabaseFromAssetAsync: jest.fn(async () => {}),
  openDatabaseAsync: jest.fn(),
}));

/** A database handle whose version check gives `version`, or fails like a broken file. */
function handle(version: string | Error) {
  return {
    execAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async () => {
      if (version instanceof Error) throw version;
      return { value: version };
    }),
    closeAsync: jest.fn(async () => {}),
  };
}

function Probe() {
  const db = useFoodsDb();
  return <Text>{db === undefined ? 'opening' : db === null ? 'unavailable' : 'ready'}</Text>;
}

const opens = (...handles: ReturnType<typeof handle>[]) => {
  for (const h of handles) jest.mocked(openDatabaseAsync).mockResolvedValueOnce(h as never);
};

beforeEach(() => {
  jest.mocked(importDatabaseFromAssetAsync).mockClear();
  jest.mocked(openDatabaseAsync).mockReset();
});

test('a good copy opens read-only, checked by its version', async () => {
  const good = handle(FOODS_VERSION);
  opens(good);
  await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  expect(await screen.findByText('ready')).toBeOnTheScreen();
  expect(importDatabaseFromAssetAsync).toHaveBeenCalledTimes(1);
  expect(jest.mocked(importDatabaseFromAssetAsync).mock.calls[0][1]).toMatchObject({ forceOverwrite: false });
  expect(good.execAsync).toHaveBeenCalledWith('PRAGMA query_only = ON');
});

test("a copy that can't be read is copied again, then used", async () => {
  const broken = handle(new Error('file is not a database'));
  opens(broken, handle(FOODS_VERSION));
  await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  expect(await screen.findByText('ready')).toBeOnTheScreen();
  expect(broken.closeAsync).toHaveBeenCalled();
  expect(jest.mocked(importDatabaseFromAssetAsync).mock.calls[1][1]).toMatchObject({ forceOverwrite: true });
});

test('a copy from another version is replaced', async () => {
  opens(handle('fdc-2023'), handle(FOODS_VERSION));
  await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  expect(await screen.findByText('ready')).toBeOnTheScreen();
  expect(jest.mocked(importDatabaseFromAssetAsync).mock.calls[1][1]).toMatchObject({ forceOverwrite: true });
});

test("if it still can't be read, food search is unavailable", async () => {
  opens(handle(new Error('disk I/O error')), handle(new Error('disk I/O error')));
  await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  expect(await screen.findByText('unavailable')).toBeOnTheScreen();
});

test('a database that finishes opening after the app let go of it is closed', async () => {
  const late = handle(FOODS_VERSION);
  let finish = (_: unknown) => {};
  jest.mocked(openDatabaseAsync).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)) as never);
  const { unmount } = await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  await unmount();
  finish(late);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(late.closeAsync).toHaveBeenCalled();
});

test('once the new copy opens, older copies are deleted, never the current one', async () => {
  const folder = new Directory(Paths.document, 'SQLite');
  folder.create();
  const file = (name: string) => new File(folder, name);
  const current = `foods-${FOODS_VERSION}.db`;
  for (const name of ['foods-fdc-2023.db', 'foods-fdc-2023.db-wal', current, 'muvlet.db']) file(name).create();
  opens(handle(FOODS_VERSION));
  await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  expect(await screen.findByText('ready')).toBeOnTheScreen();
  expect(file('foods-fdc-2023.db').exists).toBe(false);
  expect(file('foods-fdc-2023.db-wal').exists).toBe(false);
  expect(file(current).exists).toBe(true);
  expect(file('muvlet.db').exists).toBe(true);
});

test('a phone holding the first 2024 copy opens the new one and deletes the old', async () => {
  const folder = new Directory(Paths.document, 'SQLite');
  folder.create({ idempotent: true });
  const file = (name: string) => new File(folder, name);
  for (const name of ['foods-fdc-2024.db', 'foods-fdc-2024.db-wal']) file(name).create();
  opens(handle(FOODS_VERSION));
  await render(
    <FoodsProvider>
      <Probe />
    </FoodsProvider>,
  );
  expect(await screen.findByText('ready')).toBeOnTheScreen();
  expect(jest.mocked(importDatabaseFromAssetAsync).mock.calls[0][0]).toBe(`foods-${FOODS_VERSION}.db`);
  expect(file('foods-fdc-2024.db').exists).toBe(false);
  expect(file('foods-fdc-2024.db-wal').exists).toBe(false);
});

test("the app's food version is the shipped database's", () => {
  const { DatabaseSync } = jest.requireActual<typeof import('node:sqlite')>('node:sqlite');
  const shipped = new DatabaseSync('assets/foods/foods-fdc-2024-2.db', { readOnly: true });
  const row = shipped.prepare("SELECT value FROM meta WHERE key = 'version'").get() as { value: string };
  expect(row.value).toBe(FOODS_VERSION);
});
