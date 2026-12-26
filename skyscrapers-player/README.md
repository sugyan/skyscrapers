# skyscrapers-player

Embeddable React component for playing [Skyscrapers](https://www.nikoli.co.jp/en/puzzles/skyscrapers/) pencil puzzles, plus a pluggable `SkyscrapersEngine` interface for generation and hint logic.

The package is transport-neutral: it ships the `<Player>` UI, the `SkyscrapersEngine` interface, and a small `convertPuzzleResult` helper for normalising the Rust solver's JSON output — but no engine implementation. Each consumer brings its own engine. In this repo, `skyscrapers-web` ships a `WasmEngine` that runs the Rust solver in-process via WebAssembly. A server-side deployment can implement `SkyscrapersEngine` against an HTTP API the same way.

## Status

Not published to npm. Two install paths:

- **Inside this monorepo:** `"skyscrapers-player": "file:../skyscrapers-player"` (what `skyscrapers-web` uses).
- **From other projects:** install the `player-dist` Git branch, which is rebuilt automatically whenever a push to `main` changes the player or its build:

  ```bash
  npm install github:sugyan/skyscrapers#player-dist
  ```

  The branch contains a self-contained installable package: the source under `src/` and a pre-built `dist/styles.css`. Your bundler (Vite, Next.js with `transpilePackages`, etc.) needs to be able to process `.ts`/`.tsx` from `node_modules`.

## Usage

```tsx
import { Player, type Puzzle } from "skyscrapers-player";
import "skyscrapers-player/styles.css";
import { MyEngine } from "./my-engine"; // your SkyscrapersEngine implementation

const engine = new MyEngine();

function App({ puzzle, solution }: { puzzle: Puzzle; solution: number[][] }) {
  return <Player puzzle={puzzle} solution={solution} engine={engine} />;
}
```

`Player` is purely the play surface — it takes a puzzle + solution + engine and renders the grid, number pad, controls, and hint panel. Puzzle generation lives on the consumer side; call `engine.generatePuzzle(n, seed, difficulty?)` to obtain a `{ puzzle, solution }` pair.

Under the grid come the number pad and the tools that go with it, Fill memo and Highlight. Below them, a bar holds the controls any puzzle has: Undo and Reset on the left, and Check and Hint on the right. Check and Hint show how many times they were used in the current play, counted the way `onAction` and `onHintRequest` report them: each `CHECK` action, including the ones Hint runs when an entry is wrong, and each hint request. Undo and Reset don't take them back.

A host that ranks plays can leave Check and Hint out with `assist`: `"hint"`, the default, shows both, `"check"` only Check, and `"none"` neither. A control that is left out has no button. Hint checks the entries before it gives a step, and marks the wrong ones, so there is no Hint without Check. Leaving Hint out during a play hides the hint on screen, and drops an answer the engine gives after that.

A completed board celebrates: a wave of rainbow colors runs over its cells, and "Completed!" bounces. A host that has a celebration of its own, such as one for every kind of puzzle it offers, can turn this one off with `celebrate={false}`. The cells then turn green and nothing moves, and the host starts its own from `onComplete`.

Passing a different puzzle starts it from scratch: the board, undo history and completion are reset. An equal puzzle passed again as new objects keeps the player's progress.

Optional callbacks:

| Prop                | Purpose                                                                                                                                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onShowHowToPlay()` | Shows a "?" button in the header that calls it.                                                                                                                                                                                                                                                   |
| `onNewPuzzle()`     | Shows a "New puzzle" link in the header that calls it.                                                                                                                                                                                                                                            |
| `onComplete()`      | Fired when every cell matches the solution, when "Completed!" appears. Fired again if the player undoes a value and completes the board again.                                                                                                                                                    |
| `onAction(action)`  | Fired with every `GameAction` just before the reducer applies it, including those the player dispatches by itself: the memo marks Hint fills in, and the check it runs when an entry is wrong. Replaying the actions through the exported reducer rebuilds the game, so a host can record a play. |
| `onHintRequest()`   | Fired each time the player asks for a hint, before the engine answers.                                                                                                                                                                                                                            |

To replay a play, reduce the recorded actions with the exported `gameReducer`, from the puzzle's initial state:

```ts
import {
  createInitialState,
  gameReducer,
  type GameAction,
} from "skyscrapers-player";

const actions: GameAction[] = []; // filled by onAction={(action) => actions.push(action)}
const game = actions.reduce(gameReducer, createInitialState(puzzle, solution));
// game.board, game.selectedCell, game.completed, ...
```

Replay it with the build of the player that recorded it, since another build's reducer may apply the same actions differently. Nothing is reported once the player is unmounted or hidden by an `<Activity>`, and an error a callback throws goes to `reportError` instead of stopping the game.

To show a replayed game, draw it with `PuzzleGrid`, the board that `Player` plays on. Without `onCellClick` it only shows the board: it takes no clicks, and doesn't look as if it did.

```tsx
<PuzzleGrid
  puzzle={game.puzzle}
  board={game.board}
  selectedCell={game.selectedCell}
  errors={game.errors}
  completed={game.completed}
/>
```

A finished board celebrates here too, and keeps still with `celebrate={false}`.

### Texts and languages

Every text the player shows comes from the `messages` prop: the controls, the dialogs, the hints and the names for screen readers. This package has them in English only, as `defaultMessages`. To show another language, or other words, pass your own texts in the same shape, which the type `Messages` describes. `PuzzleApp` and `HowToPlayModal` below take the prop too.

```tsx
import { defaultMessages, type Messages } from "skyscrapers-player";

const french: Messages = {
  ...defaultMessages, // English wherever there is no translation
  newPuzzle: "Nouvelle grille",
  hint: {
    ...defaultMessages.hint,
    confirmed: (value) => `confirmé = ${value}`,
  },
};

<Player
  puzzle={puzzle}
  solution={solution}
  engine={engine}
  messages={french}
/>;
```

A text with values in it is a function, which gets them as data and returns the whole sentence. A hint's reasoning has one for each kind of reason, in `hint.reasons`. The messages can change during a play, which goes on as it was, and what is on screen changes with them. The language of the page (`lang`) is yours to set.

### `PuzzleApp` — the whole app, not just the board

If you want the full experience rather than just the grid, mount `<PuzzleApp>`: it wraps `<Player>` with the generation form (size / seed / difficulty), the seed footer, and the How to Play modal, and only needs an engine.

```tsx
import { PuzzleApp } from "skyscrapers-player";

<PuzzleApp engine={engine} />;
```

This is what `skyscrapers-web` renders, so any other host that mounts it gets the same app. Anything platform-specific stays in the host and is wired through optional callbacks — `skyscrapers-web` uses them to keep the current puzzle's parameters in the URL:

| Prop                               | Purpose                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| `initialRequest`                   | A `{ n, seed, difficulty? }` to generate on first render. Only the first render's value is read. |
| `onGenerated(n, seed, difficulty)` | Fired after the user generates from the form (not for `initialRequest`).                         |
| `onCleared()`                      | Fired when the user leaves a puzzle via "New Puzzle".                                            |
| `celebrate`                        | Whether a completed board celebrates, as for `Player`. It does by default.                       |
| `onComplete()`                     | Fired when the user completes a puzzle, as for `Player`.                                         |
| `messages`                         | Every text of the form, the player and How to Play. English by default.                          |

`HowToPlayModal` is exported separately for hosts that want to surface the rules outside `PuzzleApp`.

## Engine interface

```ts
interface SkyscrapersEngine {
  generatePuzzle(n, seed, difficulty?): Promise<GenerateResult>;
  requestHint(puzzle, board): Promise<HintResult | null>;
  randomSeed(): bigint;
}
```

Implement these three methods against your transport of choice (WebAssembly, native IPC, HTTP) and pass the instance as the `engine` prop. The package also re-exports a transport-neutral `convertPuzzleResult(raw: PuzzleResult): GenerateResult` helper that turns the JSON shape Rust's `generate_puzzle` returns into the player's domain `Puzzle`, so your engine implementation can focus on the transport.

Seeds are `bigint`s, because the Rust generator takes a `u64`. WebAssembly bindings accept a `bigint` as it is, but `JSON.stringify` throws on one, and a JavaScript `number` cannot represent every `u64` above `Number.MAX_SAFE_INTEGER`. An engine that sends JSON should therefore send the seed as a decimal string (`seed.toString()`) and parse it into a `u64` on the other end.

See [`skyscrapers-web/src/engine/wasm-engine.ts`](https://github.com/sugyan/skyscrapers/blob/main/skyscrapers-web/src/engine/wasm-engine.ts) for a reference implementation.

## Styling

The shape of `./styles.css` depends on how you install this package:

- **In this monorepo (`file:` link):** the export points at the Tailwind v4 source entry (`src/styles/app.css`). The consuming app must run Tailwind itself (e.g. via `@tailwindcss/vite`); it will process `@import "tailwindcss"`, the `@theme` block, and an `@source "../**/*.{ts,tsx}"` directive that walks back through the symlink so the player's classes are picked up without any extra `content` configuration on the consumer side.
- **From the `player-dist` Git branch:** the export points at a pre-built `dist/styles.css` produced by `npm run build:css` in CI. Consumers can `import "skyscrapers-player/styles.css"` without having Tailwind in their own toolchain.
