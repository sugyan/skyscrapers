import { useId, type ReactNode } from "react";
import { useText } from "../i18n/locale";

interface CommonControlsProps {
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  onCheck: () => void;
  onHint: () => void;
  /**
   * The engine is working on a hint for the board on screen. Hint looks busy
   * but stays clickable: a click asks again, and the pending answer is
   * dropped.
   */
  hintPending: boolean;
  /** Whether to show Check. */
  allowCheck: boolean;
  /** Whether to show Hint. */
  allowHint: boolean;
  /** Checks in this play: presses of Check, and the checks Hint runs. */
  checksUsed: number;
  /** Presses of Hint in this play, whether or not a hint came back. */
  hintsUsed: number;
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-5 h-5"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function UndoIcon() {
  return (
    <Icon>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </Icon>
  );
}

function ResetIcon() {
  return (
    <Icon>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </Icon>
  );
}

function CheckIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </Icon>
  );
}

function HintIcon() {
  return (
    <Icon>
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </Icon>
  );
}

// Under 360 px the buttons move together, so that each keeps its label on one
// line in either language.
const buttonBase =
  "flex flex-col items-center justify-center gap-0.5 h-14 px-1 min-[360px]:px-2 text-xs whitespace-nowrap border rounded-md cursor-pointer touch-manipulation select-none";
const plainButton = `${buttonBase} min-w-14 border-gray-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed`;
// Busy rather than disabled: disabling the focused button would drop
// keyboard focus, and an answer that never comes would lock it.
const assistButton = `${buttonBase} min-w-16 min-[360px]:min-w-18 font-semibold border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/50 aria-busy:opacity-50 aria-busy:cursor-progress`;

/**
 * Check or Hint, with how many times it was used in this play.
 *
 * The count sits beside the button rather than in it, so the button's name
 * stays "Check" or "Hint" however often it is pressed; screen readers hear
 * the count as its description.
 */
function AssistButton({
  label,
  icon,
  used,
  onClick,
  busy,
}: {
  label: string;
  icon: ReactNode;
  used: number;
  onClick: () => void;
  busy?: boolean;
}) {
  const t = useText();
  const usedId = useId();
  return (
    <div className="relative">
      <button
        type="button"
        className={assistButton}
        onClick={onClick}
        aria-busy={busy}
        aria-describedby={used > 0 ? usedId : undefined}
      >
        {icon}
        {label}
      </button>
      {used > 0 && (
        <>
          <span
            className="pointer-events-none absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-600 dark:bg-amber-500 px-1 text-[11px] font-bold text-white dark:text-slate-900 tabular-nums"
            aria-hidden="true"
          >
            {used}
          </span>
          <span id={usedId} className="sr-only">
            {t.controls.used(used)}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The controls every puzzle has, whatever its rules, in one bar below the
 * puzzle's own input: Undo and Reset on the left, which only change the board,
 * and Check and Hint on the right, which tell the player something about the
 * solution. A host may count those against a play (`onAction` reports each
 * check, `onHintRequest` each hint), so they look different from the rest and
 * show how many times they were used. A host can leave out Hint, or both
 * (`assist` on `<Player>`).
 *
 * Nothing here knows Skyscrapers. The tools that belong to its number entry,
 * Fill memo and Highlight, sit with the number pad instead (see
 * `SkyscrapersTools`), so another puzzle could keep this bar as it is and
 * bring its own tools.
 */
export function CommonControls({
  canUndo,
  onUndo,
  onReset,
  onCheck,
  onHint,
  hintPending,
  allowCheck,
  allowHint,
  checksUsed,
  hintsUsed,
}: CommonControlsProps) {
  const t = useText();
  return (
    <div className="flex w-full max-w-md items-center justify-between gap-2 min-[360px]:gap-4">
      <div className="flex gap-2">
        <button
          type="button"
          className={plainButton}
          onClick={onUndo}
          disabled={!canUndo}
        >
          <UndoIcon />
          {t.controls.undo}
        </button>
        <button type="button" className={plainButton} onClick={onReset}>
          <ResetIcon />
          {t.controls.reset}
        </button>
      </div>
      {(allowCheck || allowHint) && (
        <div className="flex gap-2">
          {allowCheck && (
            <AssistButton
              label={t.controls.check}
              icon={<CheckIcon />}
              used={checksUsed}
              onClick={onCheck}
            />
          )}
          {allowHint && (
            <AssistButton
              label={t.controls.hint}
              icon={<HintIcon />}
              used={hintsUsed}
              onClick={onHint}
              busy={hintPending}
            />
          )}
        </div>
      )}
    </div>
  );
}
