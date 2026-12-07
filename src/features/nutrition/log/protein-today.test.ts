import { proteinTile } from './protein-today';

test("a target gives what's left and the ring's share; past the target it's 0 and full; with none, what was eaten", () => {
  expect(proteinTile(40, 140)).toEqual({ left: 100, share: 40 / 140 });
  expect(proteinTile(139.6, 140)).toEqual({ left: 0, share: 139.6 / 140 });
  expect(proteinTile(200, 140)).toEqual({ left: 0, share: 1 });
  expect(proteinTile(0, 140)).toEqual({ left: 140, share: 0 });
  expect(proteinTile(39.6, null)).toEqual({ eaten: 40 });
});
