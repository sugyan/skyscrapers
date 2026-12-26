import { HIGHLIGHT_FILL, HIGHLIGHT_INK } from "../utils/highlight";

interface BoardCellProps {
  value: number | null;
  given: boolean;
  candidates: Set<number>;
  blocked?: Set<number>;
  selected: boolean;
  sameValue: boolean;
  sameCandidate: boolean;
  hasError: boolean;
  completed: boolean;
  celebrate: boolean;
  hintTarget?: boolean;
  hintLine?: boolean;
  row: number;
  col: number;
  n: number;
  onClick?: () => void;
}

const PLAIN_FILL = "bg-board-bg dark:bg-board-bg-dark";

function CandidatesGrid({
  candidates,
  blocked,
  n,
  ink,
}: {
  candidates: Set<number>;
  blocked?: Set<number>;
  n: number;
  ink: string;
}) {
  if (candidates.size === 0) return null;

  const cols = n <= 6 ? n : Math.ceil(n / 2);

  return (
    <div
      className="grid items-center justify-items-center leading-none"
      style={{
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gridTemplateRows: n > 6 ? "repeat(2, 1fr)" : "1fr",
      }}
    >
      {Array.from({ length: (n > 6 ? 2 : 1) * cols }, (_, i) => {
        const num = i + 1;
        const present = num <= n && candidates.has(num);
        const isBlocked = present && (blocked?.has(num) ?? false);
        const cls = isBlocked
          ? "text-candidate text-gray-300/50 line-through dark:text-slate-700/60"
          : `text-candidate ${ink}`;
        return (
          <span key={i} className={cls}>
            {present ? num : ""}
          </span>
        );
      })}
    </div>
  );
}

export function BoardCell({
  value,
  given,
  candidates,
  blocked,
  selected,
  sameValue,
  sameCandidate,
  hasError,
  completed,
  celebrate,
  hintTarget = false,
  hintLine = false,
  row,
  col,
  n,
  onClick,
}: BoardCellProps) {
  const base =
    "cell-size flex items-center justify-center border border-board-border dark:border-board-border-dark transition-colors duration-100 text-xl touch-manipulation";

  // The fill says what the cell is, and a ring which one is selected, so a
  // selected cell keeps its fill. A gap inside the ring sets it off from a
  // fill close to its own color, as the highlighted digit's is.
  const fill = completed
    ? celebrate
      ? given
        ? "cell-rainbow [--rainbow-ink:var(--color-gray-800)]"
        : "cell-rainbow [--rainbow-ink:var(--color-blue-800)]"
      : "bg-completed-bg dark:bg-completed-bg-dark"
    : hasError
      ? "bg-error-bg dark:bg-error-bg-dark"
      : hintTarget
        ? "bg-amber-200 dark:bg-amber-700/50"
        : hintLine
          ? "bg-hint-line-bg dark:bg-hint-line-bg-dark"
          : sameValue
            ? HIGHLIGHT_FILL
            : sameCandidate
              ? "bg-highlight-bg dark:bg-highlight-bg-dark"
              : given
                ? "bg-given-bg dark:bg-given-bg-dark"
                : PLAIN_FILL;

  const ring = completed
    ? ""
    : selected
      ? "inset-ring-2 inset-ring-selected-ring dark:inset-ring-selected-ring-dark ring-3 ring-board-bg dark:ring-board-bg-dark ring-inset sm:inset-ring-3 sm:ring-5 z-10"
      : hintTarget
        ? "ring-2 ring-amber-500 ring-inset z-10"
        : "";

  const font = given ? "font-bold" : "font-normal";
  const ink =
    fill === HIGHLIGHT_FILL
      ? HIGHLIGHT_INK
      : given
        ? "text-gray-800 dark:text-slate-100"
        : "text-blue-600 dark:text-blue-400";

  // Memo digits are notes, fainter than the placed ones. On a colored fill
  // they need a little more to look as faint as on a plain cell, not fainter.
  const memoInk =
    fill === PLAIN_FILL
      ? "text-gray-500 dark:text-slate-400"
      : "text-gray-600 dark:text-slate-300/80";

  const style =
    completed && celebrate
      ? ({ "--rainbow-delay": `${(row + col) * 0.15}s` } as React.CSSProperties)
      : undefined;

  return (
    <div
      className={`${base} ${fill} ${ring} ${font} ${ink} ${onClick ? "cursor-pointer" : ""}`}
      style={style}
      onClick={onClick}
    >
      {value != null ? (
        value
      ) : (
        <CandidatesGrid
          candidates={candidates}
          blocked={blocked}
          n={n}
          ink={memoInk}
        />
      )}
    </div>
  );
}
