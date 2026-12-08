import { parseCsv } from './csv';

test('quoted commas, doubled quotes and line breaks', () => {
  const text = [
    '"fdc_id","description","note"',
    '"1","Chicken, roasted","plain"',
    '"2","Banana ""medium""","two',
    'lines"',
    '3,Oats,',
    '',
  ].join('\n');
  expect(parseCsv(text)).toEqual([
    { fdc_id: '1', description: 'Chicken, roasted', note: 'plain' },
    { fdc_id: '2', description: 'Banana "medium"', note: 'two\nlines' },
    { fdc_id: '3', description: 'Oats', note: '' },
  ]);
});

test('Windows line endings and a filter for the rows worth keeping', () => {
  const text = '"id","n"\r\n"1","a"\r\n"2","b"\r\n';
  expect(parseCsv(text, (row) => row.id === '2')).toEqual([{ id: '2', n: 'b' }]);
});
