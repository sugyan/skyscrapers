import { useEffect, useRef, useState } from "react";
import { useMessages } from "../messages/context";
import { HighlightPill, HighlightPanel } from "./HighlightSelector";

interface SkyscrapersToolsProps {
  n: number;
  highlightValue: number | null;
  onHighlightChange: (next: number | null) => void;
  onFillCandidates: () => void;
}

/**
 * The tools that belong to Skyscrapers' number entry, under the number pad:
 * Fill memo, which writes every possible candidate into the empty cells, and
 * Highlight, which marks one digit across the board. Unlike the controls in
 * `CommonControls`, they only make sense for a puzzle filled with numbers.
 */
export function SkyscrapersTools({
  n,
  highlightValue,
  onHighlightChange,
  onFillCandidates,
}: SkyscrapersToolsProps) {
  const t = useMessages();
  const [highlightOpen, setHighlightOpen] = useState(false);
  const pillRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!highlightOpen) return;
    // Close on a click outside the picker, not on pointerdown. The panel
    // takes up room in the layout, so closing it as a press starts would move
    // the controls below it (Undo, Reset, Check, Hint) out from under the
    // pointer before the press ends, and their click would be lost.
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!pillRef.current?.contains(t) && !panelRef.current?.contains(t)) {
        setHighlightOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Close only the panel; stop Player's window-level Escape from also
        // deselecting the current cell or clearing the active highlight.
        e.stopPropagation();
        setHighlightOpen(false);
        return;
      }
      // While focus is in the picker, keep keys Player handles globally
      // (digits, Space, Backspace/Delete, arrows, Tab) from bubbling to its
      // window-level handler and mutating the board.
      const a = document.activeElement;
      if (pillRef.current?.contains(a) || panelRef.current?.contains(a)) {
        e.stopPropagation();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [highlightOpen]);

  const handleSelect = (v: number) => {
    onHighlightChange(v === highlightValue ? null : v);
    setHighlightOpen(false);
  };
  const handleClear = () => {
    onHighlightChange(null);
    setHighlightOpen(false);
  };

  return (
    <div className="flex flex-col gap-2 w-full max-w-md">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="px-3 py-1.5 text-sm border border-gray-400 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 cursor-pointer hover:bg-gray-200 dark:hover:bg-slate-700 touch-manipulation select-none"
          onClick={onFillCandidates}
        >
          {t.controls.fillMemo}
        </button>
        <div className="flex" ref={pillRef}>
          <HighlightPill
            active={highlightValue !== null}
            value={highlightValue}
            open={highlightOpen}
            onToggle={() => setHighlightOpen((o) => !o)}
          />
        </div>
      </div>
      {highlightOpen && (
        <div ref={panelRef}>
          <HighlightPanel
            n={n}
            value={highlightValue}
            onSelect={handleSelect}
            onClear={handleClear}
          />
        </div>
      )}
    </div>
  );
}
