import {
  useReducer,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { BoardCell, Puzzle, GameAction } from "../state/types";
import type {
  Difficulty,
  HintResult,
  SkyscrapersEngine,
} from "../engine/types";
import { MessagesContext, useMessages } from "../messages/context";
import { defaultMessages, type Messages } from "../messages/default-messages";
import { createInitialState, gameReducer } from "../state/reducer";
import { relevantCells } from "../utils/hint";
import {
  blockedValuesAt,
  boardsEqual,
  withAllCandidatesFilled,
} from "../utils/board";
import { PuzzleGrid } from "./PuzzleGrid";
import { NumberPad } from "./NumberPad";
import { SkyscrapersTools } from "./SkyscrapersTools";
import { CommonControls } from "./CommonControls";
import { HintPanel, type HintProblem } from "./HintPanel";
import { ConfirmDialog } from "./ConfirmDialog";

const DOUBLE_TAP_MS = 350;

// A hint request the engine hasn't answered yet.
interface PendingHint {
  // The board it asks about, memo marks filled in.
  board: BoardCell[][];
  // Whether Hint filled in those memo marks.
  autoFilled: boolean;
}

export interface PlayerProps {
  /**
   * The puzzle to play, with its `solution`. Passing a different puzzle or
   * solution starts that puzzle from scratch: the board, undo history and
   * completion are reset.
   */
  puzzle: Puzzle;
  solution: number[][];
  engine: SkyscrapersEngine;
  difficulty?: Difficulty | null;
  /**
   * Every text the player shows, hints and accessible names included. English
   * by default. They can change during a play, which goes on as it was.
   */
  messages?: Messages;
  /**
   * The help the player may ask for, which uses the solution: `"hint"`, the
   * default, shows Check and Hint, `"check"` only Check, and `"none"`
   * neither. Hint checks the entries before it gives a step, and marks the
   * wrong ones, so there is no Hint without Check. A host that ranks plays
   * can leave them out where help would not be fair.
   *
   * Leaving Hint out during a play hides the hint on screen, and drops an
   * answer the engine gives after that.
   */
  assist?: "none" | "check" | "hint";
  /**
   * Whether a completed board celebrates, as it does by default: a wave of
   * rainbow colors runs over its cells, and "Completed!" bounces. With
   * `false` its cells turn green and nothing moves, for a host that has a
   * celebration of its own, which it can start from `onComplete`.
   */
  celebrate?: boolean;
  onNewPuzzle?: () => void;
  onShowHowToPlay?: () => void;
  /**
   * Called when every cell matches the solution, when "Completed!" appears.
   * Called again if the player undoes a value and completes the board again.
   */
  onComplete?: () => void;
  /**
   * Called with every action that reaches the board's reducer, just before
   * the reducer applies it: the player's input, Undo, Reset and Check, and
   * the actions the player dispatches by itself, such as the memo marks Hint
   * fills in and the check Hint runs when an entry is wrong. Actions that
   * leave the state as it was are reported too. Feeding the reported actions,
   * in order, through `gameReducer` from `createInitialState(puzzle,
   * solution)`, both exported by this package, rebuilds the game after each
   * of them, so a host can record a play and replay it. The host adds its own
   * timestamps.
   *
   * Nothing is reported once the player is unmounted or hidden by an
   * `<Activity>`: a hint that arrives after that is dropped. An error the
   * callback throws is reported with `reportError` (logged where there is
   * none), and the game carries on.
   */
  onAction?: (action: GameAction) => void;
  /**
   * Called each time the player asks for a hint, before the engine answers,
   * whether or not a hint comes back. An error it throws is reported as for
   * `onAction`, and the hint is still asked for.
   */
  onHintRequest?: () => void;
}

/**
 * The play surface for one puzzle.
 *
 * The session below reads `puzzle` and `solution` once, when it mounts, so it
 * is remounted whenever they change to another puzzle; otherwise its board,
 * history and completion would still belong to the previous one. The key is
 * built from the puzzle's content rather than its object identity, so a host
 * that rebuilds an equal puzzle on every render keeps the player's progress.
 */
export function Player({ messages = defaultMessages, ...props }: PlayerProps) {
  return (
    <MessagesContext value={messages}>
      <PuzzleSession key={puzzleKey(props.puzzle, props.solution)} {...props} />
    </MessagesContext>
  );
}

// Identifies a puzzle by its givens, clues and solution.
function puzzleKey({ board, clues }: Puzzle, solution: number[][]): string {
  return JSON.stringify([
    board.map((row) => row.map((cell) => (cell.given ? cell.value : null))),
    [clues.top, clues.bottom, clues.left, clues.right],
    solution,
  ]);
}

/**
 * Whether a key pressed on `target` is meant for something other than the
 * board: a text field, select or contenteditable anywhere on the page, or an
 * open dialog such as How to Play or the Reset confirmation. The shortcuts
 * listen on window, so they hear those keys too, and must leave them alone:
 * acting on them would change the board behind the field or dialog, and
 * preventing their default would stop Backspace, Space, Tab and the arrows
 * from working there.
 *
 * A dialog the player itself sits in doesn't count, so a host can show the
 * whole player in a modal and keep its shortcuts, even when it mounts the
 * player in a shadow root inside that modal.
 */
function isForAnotherElement(
  target: EventTarget | null,
  player: Element | null,
): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target.matches("input, textarea, select") ||
    (target instanceof HTMLElement && target.isContentEditable)
  ) {
    return true;
  }
  const dialog = target.closest("dialog[open]");
  return dialog !== null && !containsAcrossShadowRoots(dialog, player);
}

/**
 * Whether `node` is `ancestor` or inside it. Unlike `Node.contains`, this
 * also looks through shadow roots, treating a shadow root's host as its
 * parent.
 */
function containsAcrossShadowRoots(ancestor: Node, node: Node | null): boolean {
  let current = node;
  while (current !== null) {
    if (ancestor.contains(current)) return true;
    const root = current.getRootNode();
    current = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

/**
 * Calls one of the host's callbacks. An error it throws is reported, as an
 * uncaught one would be, instead of being thrown into the player, where it
 * would leave the input or the hint request that called it half done.
 */
function callHost<A extends unknown[]>(
  callback: ((...args: A) => void) | undefined,
  ...args: A
): void {
  try {
    callback?.(...args);
  } catch (error) {
    if (typeof reportError === "function") reportError(error);
    else console.error(error);
  }
}

function PuzzleSession({
  puzzle,
  solution,
  engine,
  difficulty,
  assist = "hint",
  celebrate = true,
  onNewPuzzle,
  onShowHowToPlay,
  onComplete,
  onAction,
  onHintRequest,
}: Omit<PlayerProps, "messages">) {
  const t = useMessages();
  const [state, reducerDispatch] = useReducer(
    gameReducer,
    { puzzle, solution },
    ({ puzzle, solution }) => createInitialState(puzzle, solution),
  );

  // Whether this session is on screen. Once it is unmounted (a different
  // puzzle remounts it) or an <Activity> hides it, it takes no more actions:
  // an engine's late answer, or a key its window listener hears before React
  // removes that listener, would reach no reducer the player shows, yet the
  // host would record it. A layout effect's cleanup runs in the commit that
  // removes the session, before the passive cleanups that remove the listener.
  const liveRef = useRef(false);
  useLayoutEffect(() => {
    liveRef.current = true;
    return () => {
      liveRef.current = false;
    };
  }, []);

  // Every action goes through here, so the host hears of each one, including
  // those the player dispatches by itself. The latest callbacks are read
  // through refs, as onComplete is below.
  const onActionRef = useRef(onAction);
  const onHintRequestRef = useRef(onHintRequest);
  useEffect(() => {
    onActionRef.current = onAction;
    onHintRequestRef.current = onHintRequest;
  }, [onAction, onHintRequest]);
  // How many times this play used Check and Hint, shown on their buttons.
  // They count what the host hears of: each CHECK action, including the ones
  // Hint runs, and each hint request. Reset and Undo leave them as they are,
  // since the player was told something all the same.
  const [checksUsed, setChecksUsed] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const rawDispatch = useCallback((action: GameAction) => {
    if (!liveRef.current) return;
    if (action.type === "CHECK") setChecksUsed((count) => count + 1);
    // Queued before the host hears of it. The reducer applies it at the next
    // render all the same, and an action the host's callback sets off (by
    // pressing a key, say) is then applied after this one, in the order the
    // host heard of them.
    reducerDispatch(action);
    callHost(onActionRef.current, action);
  }, []);

  // The help the host lets the player ask for. Hint checks the entries before
  // it gives a step, so it never comes without Check.
  const allowCheck = assist !== "none";
  const allowHint = assist === "hint";

  const [hint, setHint] = useState<HintResult | null>(null);
  const [hintError, setHintError] = useState<HintProblem | null>(null);
  const [hintAutoFilledMemo, setHintAutoFilledMemo] = useState(false);
  const [pendingHint, setPendingHint] = useState<PendingHint | null>(null);
  const [filterValue, setFilterValue] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const lastTapRef = useRef<{ r: number; c: number; t: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Hint requests are numbered, and `handleHint` shows an answer only if its
  // request is still the latest: a click while the engine works asks again.
  const hintRequestRef = useRef(0);
  // Counts the actions that may have changed the board (see `dispatch`), so
  // `handleHint` can tell whether any came while the engine worked.
  const boardEditsRef = useRef(0);
  // The board on screen, to compare with the one an answer is about.
  const boardRef = useRef(state.board);
  useLayoutEffect(() => {
    boardRef.current = state.board;
  }, [state.board]);
  // Whether a cell was selected or deselected since the latest hint request.
  const selectionChangedRef = useRef(false);
  // Whether the player may ask for hints now, for an answer that arrives
  // after the host left Hint out.
  const allowHintRef = useRef(allowHint);
  useLayoutEffect(() => {
    allowHintRef.current = allowHint;
  }, [allowHint]);

  // Hint looks busy while the engine works on the board on screen. Once the
  // board changes, the answer on its way will be dropped, so there is nothing
  // to wait for; undoing back to that board makes it worth waiting for again.
  const hintPending =
    pendingHint !== null && boardsEqual(pendingHint.board, state.board);

  // Tell the host about each completion once, when `completed` turns true.
  // The effect also re-runs while the board stays completed (React re-creates
  // effects when an `<Activity>` boundary is shown again, and on Fast
  // Refresh), so remember whether this completion was reported: refs survive
  // those re-runs. The latest onComplete is read through a ref, so a host that
  // passes a new function on every render is still called once.
  const onCompleteRef = useRef(onComplete);
  const reportedRef = useRef(false);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  useEffect(() => {
    if (!state.completed) {
      reportedRef.current = false;
    } else if (!reportedRef.current) {
      reportedRef.current = true;
      onCompleteRef.current?.();
    }
  }, [state.completed]);

  const dispatch = useCallback(
    (action: GameAction) => {
      // Any board-modifying action invalidates the current hint. One still
      // being computed is checked against the board when it arrives, since
      // these actions don't always change the board (see `handleHint`).
      switch (action.type) {
        case "SET_VALUE":
        case "CLEAR_CELL":
        case "TOGGLE_CANDIDATE":
        case "CLEAR_CANDIDATES":
        case "RESET":
        case "APPLY_HINT":
        case "FILL_ALL_CANDIDATES":
        case "UNDO":
          boardEditsRef.current++;
          setHint(null);
          setHintError(null);
          setHintAutoFilledMemo(false);
          break;
        case "SELECT_CELL":
        case "DESELECT":
          selectionChangedRef.current = true;
          break;
        default:
          break;
      }
      rawDispatch(action);
    },
    [rawDispatch],
  );

  const handleHint = useCallback(async () => {
    setHintsUsed((count) => count + 1);
    callHost(onHintRequestRef.current);
    // Each click asks afresh: an answer still due for an earlier click is
    // dropped when it arrives.
    const request = ++hintRequestRef.current;

    // Pre-check: any user-placed value disagreeing with the solution makes
    // the solver's "next step" reasoning unsound — surface that first.
    const errors = new Set<string>();
    const n = puzzle.n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const v = state.board[r][c].value;
        if (v !== null && !state.board[r][c].given && v !== solution[r][c]) {
          errors.add(`${r},${c}`);
        }
      }
    }
    if (errors.size > 0) {
      setPendingHint(null);
      rawDispatch({ type: "CHECK" });
      setHint(null);
      setHintError({ kind: "mistakes" });
      setHintAutoFilledMemo(false);
      return;
    }

    // Clear any stale hint before we mutate the board — otherwise the open
    // HintPanel would briefly render against the new auto-filled board while
    // the next request is in flight, showing diffs that don't match.
    setHint(null);
    setHintError(null);

    // The hint engine reads the user's pencil marks to produce a meaningful
    // candidate diff. Any empty cell with no marks would otherwise leave the
    // solver without a baseline to reason from, so fill in candidates for
    // every such cell first and surface that to the user as a notice on the
    // hint panel. Cells the user has already marked are left alone.
    const filledBoard = withAllCandidatesFilled(state.board);
    const filledNow = filledBoard !== state.board;
    if (filledNow) {
      rawDispatch({ type: "FILL_ALL_CANDIDATES" });
    }

    // The auto-fill is a board mutation the user sees regardless of how the
    // hint request resolves, so keep the notice tied to that fact — not to
    // whether a hint was actually produced. A click while the previous
    // request is pending finds the marks that one filled in: the notice
    // carries over.
    const autoFilled =
      filledNow || (hintPending && pendingHint?.autoFilled === true);

    const boardEdits = boardEditsRef.current;
    selectionChangedRef.current = false;
    setPendingHint({ board: filledBoard, autoFilled });
    let result: HintResult | null = null;
    let error: HintProblem | null = null;
    try {
      result = await engine.requestHint(puzzle, filledBoard);
      if (result === null) error = { kind: "none" };
    } catch (e) {
      error = {
        kind: "failed",
        message: e instanceof Error ? e.message : String(e),
      };
    } finally {
      // Answered, one way or another: Hint stops looking busy, unless a newer
      // request is pending.
      if (hintRequestRef.current === request) setPendingHint(null);
    }
    // A newer click asked again, and its answer is the one to show.
    if (hintRequestRef.current !== request) return;
    // The session was unmounted, or an <Activity> hid it, while the engine
    // worked: drop the answer, as no one saw it arrive. Hint has stopped
    // looking busy (see `finally`), so it can be asked again.
    if (!liveRef.current) return;
    // The host left Hint out while the engine worked: drop the answer too.
    // Hidden, it would still deselect the cell, for a hint no one sees.
    if (!allowHintRef.current) return;
    // The engine may answer late (IPC, a remote API). If the board
    // changed meanwhile, the result is about a board that's gone, and its
    // Apply would overwrite the user's newer entries: drop it, leaving the
    // panel and the selection alone. An action that left the board as it was
    // (Fill memo with nothing left to fill, a digit on a given) doesn't count.
    if (
      boardEditsRef.current !== boardEdits &&
      !boardsEqual(boardRef.current, filledBoard)
    ) {
      return;
    }
    setHint(result);
    setHintError(error);
    setHintAutoFilledMemo(autoFilled);
    // Deselect, so the next input can't land in a cell that was selected
    // before asking for the hint. A cell selected while waiting was picked
    // after asking, so it stays selected.
    if (result !== null && !selectionChangedRef.current) {
      rawDispatch({ type: "DESELECT" });
    }
  }, [
    engine,
    puzzle,
    solution,
    state.board,
    hintPending,
    pendingHint,
    rawDispatch,
  ]);

  const handleApplyHint = useCallback(() => {
    if (!hint) return;
    dispatch({
      type: "APPLY_HINT",
      actions: hint.step.actions,
      sync: {
        cells: relevantCells(hint),
        candidates: hint.candidates,
      },
    });
  }, [hint, dispatch]);

  const handleCloseHint = useCallback(() => {
    setHint(null);
    setHintError(null);
    setHintAutoFilledMemo(false);
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (isForAnotherElement(e.target, rootRef.current)) return;

      const n = puzzle.n;
      const key = e.key;

      // Undo: Ctrl/Cmd+Z. Only fire when there is something to undo, so a
      // no-op shortcut press doesn't clear the active hint via the dispatch
      // wrapper.
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        key.toLowerCase() === "z"
      ) {
        if (state.history.length === 0) return;
        e.preventDefault();
        dispatch({ type: "UNDO" });
        return;
      }

      // Space toggles input mode
      if (key === " ") {
        e.preventDefault();
        dispatch({
          type: "SET_INPUT_MODE",
          mode: state.inputMode === "answer" ? "candidate" : "answer",
        });
        return;
      }

      // Digits 1-n
      const digit = parseInt(key, 10);
      if (digit >= 1 && digit <= n) {
        if (state.selectedCell === null) {
          setFilterValue((prev) => (prev === digit ? null : digit));
        } else if (state.inputMode === "candidate") {
          dispatch({ type: "TOGGLE_CANDIDATE", value: digit });
        } else {
          dispatch({ type: "SET_VALUE", value: digit });
        }
        return;
      }

      // Clear
      if (key === "0" || key === "Backspace" || key === "Delete") {
        if (
          state.selectedCell !== null &&
          !state.board[state.selectedCell[0]][state.selectedCell[1]].given
        ) {
          e.preventDefault();
          if (state.inputMode === "candidate") {
            dispatch({ type: "CLEAR_CANDIDATES" });
          } else {
            dispatch({ type: "CLEAR_CELL" });
          }
        }
        return;
      }

      // Escape
      if (key === "Escape") {
        if (state.selectedCell !== null) {
          dispatch({ type: "DESELECT" });
        } else {
          setFilterValue(null);
        }
        return;
      }

      // Arrow keys
      if (state.selectedCell !== null) {
        const [r, c] = state.selectedCell;
        let nr = r;
        let nc = c;

        if (key === "ArrowUp") nr = Math.max(0, r - 1);
        else if (key === "ArrowDown") nr = Math.min(n - 1, r + 1);
        else if (key === "ArrowLeft") nc = Math.max(0, c - 1);
        else if (key === "ArrowRight") nc = Math.min(n - 1, c + 1);
        else if (key === "Tab") {
          e.preventDefault();
          // Move to next empty cell
          for (let i = 1; i < n * n; i++) {
            const idx = (r * n + c + i) % (n * n);
            const tr = Math.floor(idx / n);
            const tc = idx % n;
            if (
              state.board[tr][tc].value === null &&
              !state.board[tr][tc].given
            ) {
              dispatch({ type: "SELECT_CELL", row: tr, col: tc });
              return;
            }
          }
          return;
        } else {
          return;
        }

        if (nr !== r || nc !== c) {
          e.preventDefault();
          dispatch({ type: "SELECT_CELL", row: nr, col: nc });
        }
      }
    },
    [
      puzzle.n,
      state.selectedCell,
      state.board,
      state.inputMode,
      state.history.length,
      dispatch,
    ],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const selectedCell =
    state.selectedCell !== null
      ? state.board[state.selectedCell[0]][state.selectedCell[1]]
      : null;

  // A hint, or why there is none, shows only while hints are allowed: a host
  // that leaves Hint out mid-play hides the one on screen.
  const shownHint = allowHint ? hint : null;
  const shownHintError = allowHint ? hintError : null;

  return (
    <div
      ref={rootRef}
      className="flex flex-col items-center p-5 sm:p-8"
      onClick={(e) => {
        // Tapping the outer container's empty area (not grid/numpad/etc.)
        // clears any current selection.
        if (e.target === e.currentTarget && state.selectedCell !== null) {
          dispatch({ type: "DESELECT" });
        }
      }}
    >
      {/* A narrow phone has no room for all of this in one row. "New puzzle"
          breaks at its space then. A label in a language without spaces goes
          to a second row whole instead of breaking inside a word. */}
      <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1 mb-5 w-full max-w-md break-keep">
        <h1 className="text-2xl font-bold">{t.title}</h1>
        {difficulty && (
          <span className="text-xs px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700">
            {t.difficulties[difficulty]}
          </span>
        )}
        {onShowHowToPlay && (
          <button
            onClick={onShowHowToPlay}
            className="w-7 h-7 rounded-full border border-gray-400 dark:border-slate-500 text-sm font-bold text-gray-500 dark:text-gray-400 cursor-pointer hover:bg-gray-200 dark:hover:bg-slate-700"
            aria-label={t.howToPlay}
          >
            ?
          </button>
        )}
        {onNewPuzzle && (
          <div className="grow basis-[min-content] text-right">
            <button
              onClick={onNewPuzzle}
              className="text-sm text-blue-600 dark:text-blue-400 underline cursor-pointer hover:text-blue-800 dark:hover:text-blue-300"
            >
              {t.newPuzzle}
            </button>
          </div>
        )}
      </div>
      {/* When nothing is to move, it goes into the gap under the header, so
          that the board stays where it is. It is smaller there, and a darker
          green keeps it easy to read. */}
      {state.completed && (
        <p
          className={`dark:text-green-400 font-bold ${
            celebrate
              ? "text-green-600 text-xl mb-3 animate-bounce motion-reduce:animate-none"
              : "text-green-700 text-base leading-5 -mt-5"
          }`}
        >
          {t.completed}
        </p>
      )}
      <PuzzleGrid
        puzzle={puzzle}
        board={state.board}
        selectedCell={state.selectedCell}
        highlightValue={filterValue}
        errors={state.errors}
        completed={state.completed}
        celebrate={celebrate}
        hint={shownHint}
        onCellClick={(row, col) => {
          const cell = state.board[row][col];
          const now = Date.now();
          const prev = lastTapRef.current;
          const isDouble =
            prev !== null &&
            prev.r === row &&
            prev.c === col &&
            now - prev.t <= DOUBLE_TAP_MS;

          if (
            isDouble &&
            !cell.given &&
            cell.value === null &&
            cell.candidates.size > 0
          ) {
            const blocked = blockedValuesAt(state.board, row, col);
            const effective: number[] = [];
            for (const v of cell.candidates) {
              if (!blocked.has(v)) effective.push(v);
            }
            if (effective.length === 1) {
              const only = effective[0];
              if (
                state.selectedCell === null ||
                state.selectedCell[0] !== row ||
                state.selectedCell[1] !== col
              ) {
                dispatch({ type: "SELECT_CELL", row, col });
              }
              dispatch({ type: "SET_VALUE", value: only });
              lastTapRef.current = null;
              return;
            }
          }

          lastTapRef.current = { r: row, c: col, t: now };

          if (
            state.selectedCell !== null &&
            state.selectedCell[0] === row &&
            state.selectedCell[1] === col
          ) {
            dispatch({ type: "DESELECT" });
          } else {
            dispatch({ type: "SELECT_CELL", row, col });
          }
        }}
      />
      {/* The puzzle's own input: the number pad and the tools that go with
          it. Below them, the controls any puzzle has. */}
      <NumberPad
        n={puzzle.n}
        board={state.board}
        currentValue={selectedCell?.value ?? null}
        currentCandidates={selectedCell?.candidates ?? null}
        answerDisabled={selectedCell === null || selectedCell.given}
        memoDisabled={
          selectedCell === null ||
          selectedCell.given ||
          selectedCell.value !== null
        }
        onAnswer={(value) => dispatch({ type: "SET_VALUE", value })}
        onClearAnswer={() => dispatch({ type: "CLEAR_CELL" })}
        onToggleCandidate={(value) =>
          dispatch({ type: "TOGGLE_CANDIDATE", value })
        }
        onClearCandidates={() => dispatch({ type: "CLEAR_CANDIDATES" })}
      />
      <SkyscrapersTools
        n={puzzle.n}
        highlightValue={filterValue}
        onHighlightChange={setFilterValue}
        onFillCandidates={() => dispatch({ type: "FILL_ALL_CANDIDATES" })}
      />
      <hr className="my-4 w-full max-w-md border-gray-200 dark:border-slate-700" />
      <CommonControls
        canUndo={state.history.length > 0}
        onUndo={() => dispatch({ type: "UNDO" })}
        onReset={() => setConfirmReset(true)}
        onCheck={() => dispatch({ type: "CHECK" })}
        onHint={handleHint}
        hintPending={hintPending}
        allowCheck={allowCheck}
        allowHint={allowHint}
        checksUsed={checksUsed}
        hintsUsed={hintsUsed}
      />
      <HintPanel
        hint={shownHint}
        error={shownHintError}
        autoFilledMemo={hintAutoFilledMemo}
        board={state.board}
        onApply={handleApplyHint}
        onClose={handleCloseHint}
      />
      {confirmReset && (
        <ConfirmDialog
          title={t.controls.resetTitle}
          message={t.controls.resetMessage}
          confirmLabel={t.controls.reset}
          cancelLabel={t.cancel}
          destructive
          onConfirm={() => {
            dispatch({ type: "RESET" });
            setConfirmReset(false);
          }}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </div>
  );
}
