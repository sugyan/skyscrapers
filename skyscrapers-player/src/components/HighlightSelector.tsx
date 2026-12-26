import { useMessages } from "../messages/context";
import { HIGHLIGHT_FILL, HIGHLIGHT_INK } from "../utils/highlight";

interface HighlightPillProps {
  active: boolean;
  value: number | null;
  open: boolean;
  onToggle: () => void;
}

interface HighlightPanelProps {
  n: number;
  value: number | null;
  onSelect: (value: number) => void;
  onClear: () => void;
}

function ClearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

const pillBase =
  "flex items-center justify-center gap-1.5 w-full px-3 py-1.5 text-sm border rounded-md transition-colors duration-100 touch-manipulation select-none cursor-pointer";
const pillDefault =
  "border-gray-400 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-600 dark:text-slate-300";
const pillActive =
  "border-highlight dark:border-highlight-dark bg-highlight-bg dark:bg-highlight-bg-dark";

const chipBase =
  "w-9 h-9 border rounded-md text-base font-medium transition-colors duration-100 touch-manipulation select-none cursor-pointer";
const chipDefault =
  "border-gray-400 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200";
const chipActive = `border-highlight dark:border-highlight-dark ${HIGHLIGHT_FILL} ${HIGHLIGHT_INK}`;

/**
 * The button that opens the highlight picker. Shows "Highlight" when nothing is
 * highlighted and the active number, filled as on the board, otherwise.
 *
 * Highlighting is decoupled from cell selection and value entry: the number
 * pad's answer row is value-entry only, so highlighting a digit board-wide —
 * including digits not yet placed anywhere — goes through this picker (or the
 * keyboard digit shortcut when no cell is selected). Open state and dismissal
 * live in SkyscrapersTools so the panel can expand full-width in the controls
 * flow (see HighlightPanel) rather than overlaying the controls below.
 */
export function HighlightPill({
  active,
  value,
  open,
  onToggle,
}: HighlightPillProps) {
  const t = useMessages();
  return (
    <button
      type="button"
      className={`${pillBase} ${active ? pillActive : pillDefault}`}
      onClick={onToggle}
      aria-expanded={open}
      aria-label={
        value !== null
          ? t.controls.highlighting(value)
          : t.controls.highlightNumber
      }
    >
      {active ? (
        <span
          className={`rounded-[3px] px-1.5 font-semibold tabular-nums ${HIGHLIGHT_FILL} ${HIGHLIGHT_INK}`}
        >
          {value}
        </span>
      ) : (
        <span>{t.controls.highlight}</span>
      )}
    </button>
  );
}

/**
 * The 1..n chips (plus clear) for picking the highlighted number. Rendered
 * in-flow by SkyscrapersTools, under Fill memo and Highlight, so it pushes the
 * controls below down instead of overlapping them. Re-selecting the active
 * number clears it.
 */
export function HighlightPanel({
  n,
  value,
  onSelect,
  onClear,
}: HighlightPanelProps) {
  const t = useMessages();
  const active = value !== null;
  return (
    <div
      role="group"
      aria-label={t.controls.highlightNumber}
      className="flex flex-wrap justify-center gap-1.5 rounded-md border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-2"
    >
      {Array.from({ length: n }, (_, i) => {
        const v = i + 1;
        const isActive = v === value;
        return (
          <button
            key={v}
            type="button"
            className={`${chipBase} ${isActive ? chipActive : chipDefault}`}
            onClick={() => onSelect(v)}
            aria-pressed={isActive}
          >
            {v}
          </button>
        );
      })}
      <button
        type="button"
        className={`${chipBase} flex items-center justify-center ${active ? `${chipDefault} text-red-600 dark:text-red-400` : "border-gray-300 dark:border-slate-700 text-gray-300 dark:text-slate-600 cursor-not-allowed"}`}
        onClick={onClear}
        disabled={!active}
        aria-label={t.controls.clearHighlight}
      >
        <ClearIcon />
      </button>
    </div>
  );
}
