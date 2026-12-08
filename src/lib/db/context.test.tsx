import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { DbContext, useDb, useOptionalDb } from './context';
import { createTestDb } from './test-db';

function Probe() {
  const db = useOptionalDb();
  return <Text>{db ? 'has db' : 'no db'}</Text>;
}

function NeedsDb() {
  useDb();
  return null;
}

test('outside a provider there is no database', async () => {
  await render(<Probe />);
  expect(screen.getByText('no db')).toBeOnTheScreen();
});

test('inside a provider the database is there', async () => {
  const db = await createTestDb();
  await render(
    <DbContext value={db}>
      <Probe />
    </DbContext>,
  );
  expect(screen.getByText('has db')).toBeOnTheScreen();
});

test('useDb insists on a provider', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(render(<NeedsDb />)).rejects.toThrow('useDb must be used inside DbProvider');
  jest.mocked(console.error).mockRestore();
});
