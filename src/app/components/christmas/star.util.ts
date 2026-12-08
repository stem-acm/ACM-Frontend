/**
 * The points of a Star of Bethlehem centred on 0,0: four long rays, four short diagonal rays,
 * and a narrow waist between them.
 */
export function bethlehemStar(radius: number): string {
  const points: string[] = [];
  for (let index = 0; index < 16; index++) {
    const angle = (index * Math.PI) / 8 - Math.PI / 2;
    // Even points are the tips: long on the axes, short on the diagonals.
    const length = index % 2 === 1 ? radius * 0.14 : index % 4 === 0 ? radius : radius * 0.42;
    points.push(
      `${(Math.cos(angle) * length).toFixed(2)},${(Math.sin(angle) * length).toFixed(2)}`,
    );
  }
  return points.join(' ');
}

/** Star gold, and its darker edge. */
export const STAR_GOLD = '#e8b33a';
export const STAR_EDGE = '#b07d12';
/** The red of the flamboyant flower, in bloom in Mahajanga in December. */
export const FLAMBOYANT = '#d1372b';
