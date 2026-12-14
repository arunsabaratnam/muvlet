/// <reference types="node" />
import { recolour } from './build';

const SVG =
  '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><g fill="#FFF"><path d="M0 0h10v10H0z"/></g><g fill="#333"><path d="M1 1h2v2H1z"/></g></svg>';

test('recolours the strokes to the ink colour', () => {
  expect(recolour(SVG, '#1E2A3A')).toContain('fill="#1E2A3A"');
  expect(recolour(SVG, '#1E2A3A')).not.toContain('#333');
});

test('removes the white background group, so the drawing sits on any tile', () => {
  const out = recolour(SVG, '#1E2A3A');
  expect(out).not.toContain('#FFF');
  expect(out).toContain('<path d="M1 1h2v2H1z"/>');
  expect(out).not.toContain('M0 0h10v10H0z');
});
