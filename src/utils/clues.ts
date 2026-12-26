/**
 * How many buildings are visible looking along `heights` from its first
 * entry: each one taller than every building before it.
 */
export function countVisible(heights: readonly number[]): number {
  let tallest = 0;
  let count = 0;
  for (const height of heights) {
    if (height > tallest) {
      tallest = height;
      count++;
    }
  }
  return count;
}

/**
 * Every clue of a solved grid: how many buildings are visible looking into
 * each column from the top and from the bottom, and into each row from the
 * left and from the right. Counted as `Clues::from_solution` in
 * skyscrapers-core counts them.
 */
export function cluesFromSolution(
  solution: readonly (readonly number[])[],
): Record<"top" | "bottom" | "left" | "right", number[]> {
  const rows = solution;
  // The grid is square, so there are as many columns as rows.
  const cols = rows.map((_, c) => rows.map((row) => row[c]));
  const reversed = (line: readonly number[]) => [...line].reverse();
  return {
    top: cols.map((col) => countVisible(col)),
    bottom: cols.map((col) => countVisible(reversed(col))),
    left: rows.map((row) => countVisible(row)),
    right: rows.map((row) => countVisible(reversed(row))),
  };
}
