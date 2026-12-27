import init, { generate_puzzle, next_hint } from "skyscrapers-generator";
import {
  PuzzleApp,
  normalizeDifficultyParam,
  wasmEngine,
  type Difficulty,
  type PuzzleRequest,
} from "puzzle-players/skyscrapers";
import "puzzle-players/skyscrapers/styles.css";

const engine = wasmEngine(async () => {
  await init();
  return { generate_puzzle, next_hint };
});

/** The puzzle that the page's URL asks for, if any. */
function requestFromUrl(): PuzzleRequest | null {
  const params = new URLSearchParams(window.location.search);
  const nStr = params.get("n");
  const seedStr = params.get("seed");
  if (!nStr || !seedStr) return null;
  const n = Number(nStr);
  if (!Number.isInteger(n) || n < 4 || n > 8) return null;
  try {
    const seed = BigInt(seedStr);
    const difficulty = normalizeDifficultyParam(params.get("difficulty"));
    return { n, seed, difficulty };
  } catch {
    return null;
  }
}

function updateUrl(n: number, seed: string, difficulty: Difficulty | null) {
  const url = new URL(window.location.href);
  url.searchParams.set("n", String(n));
  url.searchParams.set("seed", seed);
  if (difficulty) {
    url.searchParams.set("difficulty", difficulty);
  } else {
    url.searchParams.delete("difficulty");
  }
  window.history.pushState({}, "", url);
}

function clearUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  window.history.pushState({}, "", url);
}

const initialRequest = requestFromUrl();

/**
 * The player of Skyscrapers with the engine of this repository. The puzzle's
 * parameters are in the URL, so a link leads to the same puzzle.
 */
export default function App() {
  return (
    <PuzzleApp
      engine={engine}
      initialRequest={initialRequest}
      onGenerated={updateUrl}
      onCleared={clearUrl}
    />
  );
}
