import type { CluePosition, HintResult, Line } from "../engine/types";
import type { BoardCell } from "../state/types";

/** Cells that the hint reasoning touches, gathered from actions + reason. */
export function relevantCells(hint: HintResult): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  const push = (r: number, c: number) => {
    const key = `${r},${c}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push([r, c]);
    }
  };

  for (const action of hint.step.actions) {
    push(action.row, action.col);
  }

  const reason = hint.step.reason;
  switch (reason.kind) {
    case "single-candidate":
      push(reason.row, reason.col);
      break;
    case "set-in-line":
      reason.cells.forEach(([r, c]) => push(r, c));
      break;
    case "xy-chain-elimination":
      reason.chain.forEach(([r, c]) => push(r, c));
      break;
    case "als-xz-elimination":
      reason.als_a.forEach(([r, c]) => push(r, c));
      reason.als_b.forEach(([r, c]) => push(r, c));
      break;
    case "forcing-chain-elimination":
      push(reason.assumed_cell[0], reason.assumed_cell[1]);
      break;
    default:
      break;
  }
  return out;
}

/** Lines (rows/cols) the hint references, used for grid highlighting. */
export function relevantLines(hint: HintResult): Line[] {
  const reason = hint.step.reason;
  switch (reason.kind) {
    case "unique-in-line":
    case "set-in-line":
    case "permutation-elimination":
    case "dual-clue-permutation-elimination":
    case "visibility-forcing":
      return [reason.line];
    case "fish-pattern":
      return [...reason.base_lines, ...reason.cover_lines];
    default:
      return [];
  }
}

/** Clue positions the hint references, used for grid highlighting. */
export function relevantClues(hint: HintResult): CluePosition[] {
  const reason = hint.step.reason;
  switch (reason.kind) {
    case "permutation-elimination":
    case "visibility-forcing":
    case "initial-clue-constraint":
      return [reason.clue];
    case "dual-clue-permutation-elimination":
      return [reason.clue_a, reason.clue_b];
    default:
      return [];
  }
}

export interface CellCandidateDiff {
  row: number;
  col: number;
  expected: number[];
  /** Candidates user has but the solver does not — should be removed. */
  extra: number[];
  /** Candidates the solver has but the user does not — should be added. */
  missing: number[];
  userEmpty: boolean;
  /** True iff the cell is already confirmed in the user's board. */
  confirmed: boolean;
}

/** Compute the per-cell candidate diff for cells the hint touches. */
export function candidateDiffs(
  hint: HintResult,
  board: BoardCell[][],
): CellCandidateDiff[] {
  return relevantCells(hint).map(([r, c]) => {
    const expected = hint.candidates[r][c];
    const cell = board[r][c];
    const userSet = cell.candidates;
    const expectedSet = new Set(expected);
    const extra = [...userSet].filter((v) => !expectedSet.has(v)).sort();
    const missing = expected.filter((v) => !userSet.has(v));
    return {
      row: r,
      col: c,
      expected,
      extra,
      missing,
      userEmpty: userSet.size === 0 && cell.value === null,
      confirmed: cell.value !== null,
    };
  });
}

export function hasCandidateMismatch(diffs: CellCandidateDiff[]): boolean {
  return diffs.some(
    (d) => !d.confirmed && (d.extra.length > 0 || d.missing.length > 0),
  );
}
