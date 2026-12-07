import { SvgXml } from 'react-native-svg';

/** A recipe's drawing as a whole SVG document. */
export function svgOf(art: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${art}</svg>`;
}

/** A recipe's plate, drawn. Decoration only: the recipe's name says what it is. */
export function PlateArt({ art, size }: { art: string; size: number }) {
  return (
    <SvgXml
      xml={svgOf(art)}
      width={size}
      height={size}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
