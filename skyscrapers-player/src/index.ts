// Player component (the main embeddable UI surface).
export { Player } from "./components/Player";
export type { PlayerProps } from "./components/Player";

// Ready-made single-puzzle app: generation form + `<Player>` + How to Play.
// Hosts that want the whole demo experience mount this and inject an engine;
// hosts that only want the board mount `<Player>` directly. Platform-specific
// concerns (the web app's URL query string) stay outside via callbacks.
export { PuzzleApp } from "./components/PuzzleApp";
export type { PuzzleAppProps, PuzzleRequest } from "./components/PuzzleApp";
export { HowToPlayModal } from "./components/HowToPlayModal";
export type { HowToPlayModalProps } from "./components/HowToPlayModal";

// Every text of the components above, in English, and the shape of the
// `messages` that a host can pass to them instead.
export { defaultMessages } from "./messages/default-messages";
export type { Messages } from "./messages/default-messages";

// The board on its own, for a host that shows a game without playing it, such
// as a replay (see `gameReducer` below).
export { PuzzleGrid } from "./components/PuzzleGrid";
export type { PuzzleGridProps } from "./components/PuzzleGrid";

// Engine interface + shared engine types.
//
// The player package is transport-neutral: it exposes the
// `SkyscrapersEngine` interface and the JSON shape Rust returns from
// `generate_puzzle`, but does NOT ship an engine implementation. Each
// consumer (the web demo, a remote-API client, ...) owns its own
// engine — e.g. the web demo's `WasmEngine` calls into the
// `skyscrapers-generator` WebAssembly bindings:
// https://github.com/sugyan/skyscrapers/blob/main/skyscrapers-web/src/engine/wasm-engine.ts
export type {
  SkyscrapersEngine,
  GenerateResult,
  HintResult,
  HintStep,
  HintAction,
  HintReason,
  Technique,
  Line,
  CluePosition,
  Difficulty,
} from "./engine/types";
export { DIFFICULTIES, normalizeDifficultyParam } from "./engine/types";

// Transport-neutral helpers for engines that wrap the Rust solver
// (whether over WebAssembly or as plain JSON).
export type { PuzzleResult } from "./engine/puzzle-result";
export { convertPuzzleResult } from "./engine/puzzle-result";
export { computeRowColValues } from "./utils/board";

// Domain types consumers may need for constructing or inspecting puzzles.
export type {
  Puzzle,
  BoardCell,
  ClueValue,
  GameAction,
  GameState,
  HistorySnapshot,
  InputMode,
} from "./state/types";

// The game's reducer, for replaying a play that `<Player>` reported through
// `onAction`: reducing its actions, in order, from
// `createInitialState(puzzle, solution)` rebuilds the game.
export { createInitialState, gameReducer } from "./state/reducer";

// Puzzle text encoding (round-trip with the CLI's compact format).
export { decodePuzzle, encodePuzzle } from "./utils/encoding";
