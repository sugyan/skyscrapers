import { useEffect, useRef } from "react";
import { DICTIONARIES, type Locale } from "../i18n/locale";
import { cluesFromSolution } from "../utils/clues";

export interface HowToPlayModalProps {
  onClose: () => void;
  /** The language of the rules: `"en"`, the default, or `"ja"`. */
  locale?: Locale;
}

// 4x4 example puzzle
const EXAMPLE_GRID = [
  [4, 3, 2, 1],
  [2, 1, 4, 3],
  [1, 2, 3, 4],
  [3, 4, 1, 2],
];
// Counted from the grid, so that the two can't disagree.
const CLUES = cluesFromSolution(EXAMPLE_GRID);
// Highlight row index 1: [2, 1, 4, 3], which the dictionaries go through
const HIGHLIGHT_ROW = 1;

export function HowToPlayModal({
  onClose,
  locale = "en",
}: HowToPlayModalProps) {
  const t = DICTIONARIES[locale];
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The cleanup-driven dialog.close() fires a close event we must ignore;
  // otherwise React StrictMode's mount → cleanup → remount cycle treats the
  // synthetic teardown as a user dismiss and the modal never stays open.
  const closingByCleanup = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (!dialog.open) return;
      closingByCleanup.current = true;
      dialog.close();
    };
  }, []);

  const handleClose = () => {
    if (closingByCleanup.current) {
      closingByCleanup.current = false;
      return;
    }
    onClose();
  };

  const requestClose = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  };

  return (
    <dialog
      ref={dialogRef}
      lang={locale}
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="backdrop:bg-black/50 bg-transparent p-4 max-w-md w-full m-auto break-phrases"
    >
      <div className="bg-white dark:bg-slate-800 rounded-lg max-h-[85vh] overflow-y-auto p-6 relative text-gray-900 dark:text-gray-100">
        <button
          onClick={requestClose}
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 text-xl leading-none cursor-pointer"
          aria-label={t.close}
        >
          &times;
        </button>

        <h2 className="text-xl font-bold mb-4">{t.howToPlay}</h2>

        <section className="mb-4">
          <h3 className="font-semibold mb-1">{t.rules.goal}</h3>
          <p className="text-sm leading-relaxed">{t.rules.goalText}</p>
        </section>

        <section className="mb-4">
          <h3 className="font-semibold mb-1">{t.rules.clues}</h3>
          <p className="text-sm leading-relaxed">{t.rules.cluesText}</p>
        </section>

        <section className="mb-4">
          <h3 className="font-semibold mb-2">{t.rules.example}</h3>
          <div className="flex justify-center mb-3">
            <ExampleGrid />
          </div>
          <p className="text-sm leading-relaxed">{t.rules.exampleText}</p>
          <ul className="text-sm leading-relaxed list-disc ml-5 mt-1">
            {t.rules.exampleBuildings.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
          <p className="text-sm mt-1">{t.rules.exampleResult}</p>
        </section>

        <button
          onClick={requestClose}
          className="w-full mt-2 px-4 py-2 text-sm font-medium border border-gray-400 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 cursor-pointer hover:bg-gray-200 dark:hover:bg-slate-700"
        >
          {t.rules.gotIt}
        </button>
      </div>
    </dialog>
  );
}

function ExampleGrid() {
  const n = 4;
  const cellSize = "w-9 h-9";
  const clueSize = "w-9 h-9";

  const clueCell = (value: number | null) => (
    <div
      className={`${clueSize} flex items-center justify-center text-xs text-gray-500 dark:text-gray-400 font-medium`}
    >
      {value ?? ""}
    </div>
  );

  const boardCell = (value: number, highlight: boolean) => (
    <div
      className={`${cellSize} flex items-center justify-center border border-gray-400 dark:border-slate-500 text-sm font-bold ${
        highlight
          ? "bg-blue-100 dark:bg-blue-900/40"
          : "bg-white dark:bg-slate-700"
      }`}
    >
      {value}
    </div>
  );

  return (
    <div
      className="inline-grid gap-0"
      style={{
        gridTemplateColumns: `repeat(${n + 2}, auto)`,
      }}
    >
      {/* Top clue row */}
      <div />
      {CLUES.top.map((v, i) => (
        <div key={`t${i}`}>{clueCell(v)}</div>
      ))}
      <div />

      {/* Board rows with left/right clues */}
      {EXAMPLE_GRID.map((row, r) => (
        <div key={`r${r}`} className="contents">
          {clueCell(CLUES.left[r])}
          {row.map((v, c) => (
            <div key={`c${r}${c}`}>{boardCell(v, r === HIGHLIGHT_ROW)}</div>
          ))}
          {clueCell(CLUES.right[r])}
        </div>
      ))}

      {/* Bottom clue row */}
      <div />
      {CLUES.bottom.map((v, i) => (
        <div key={`b${i}`}>{clueCell(v)}</div>
      ))}
      <div />
    </div>
  );
}
