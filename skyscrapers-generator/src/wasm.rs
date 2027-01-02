use std::cell::RefCell;
use std::str::FromStr;

use rand::SeedableRng;
use rand_chacha::ChaCha20Rng;
use serde::Serialize;
use wasm_bindgen::prelude::*;

use crate::{GeneratorParams, generate};
use skyscrapers_core::{Board, Puzzle, Solution};
use skyscrapers_solver::{Difficulty, Hints, logic::difficulty::Step, unique_solution};

#[derive(Serialize)]
struct PuzzleResult {
    puzzle: Puzzle,
    solution: Solution,
    /// The difficulty the logic solver rated the generated puzzle at.
    difficulty: Difficulty,
}

/// Generate a Skyscrapers puzzle of size `n` with the given `seed`.
///
/// When `difficulty` is provided (one of "easy", "medium", "hard", "expert",
/// "master"), the generator retries until the produced puzzle exactly matches
/// that target difficulty.
///
/// Returns a JS object with `puzzle`, `solution`, and `difficulty` fields.
/// `difficulty` is the level the logic solver rated the generated puzzle at;
/// see [`generate`].
#[wasm_bindgen]
pub fn generate_puzzle(n: u8, seed: u64, difficulty: Option<String>) -> Result<JsValue, JsError> {
    if !(1..=9).contains(&n) {
        return Err(JsError::new("n must be in range 1..=9"));
    }
    let n = n as usize;

    let parsed_difficulty = match difficulty {
        Some(s) => Some(
            Difficulty::from_str(&s)
                .map_err(|_| JsError::new(&format!("unknown difficulty: {s}")))?,
        ),
        None => None,
    };

    let mut rng = ChaCha20Rng::seed_from_u64(seed);
    let mut params = GeneratorParams::new(n);
    if let Some(d) = parsed_difficulty {
        params = params.with_target_difficulty(d);
    }
    // Distinct from the `difficulty` parameter above (the requested target):
    // this is the difficulty the solver rated the produced puzzle at.
    let (puzzle, solution, rated_difficulty) =
        generate(&mut rng, &params).map_err(|e| JsError::new(&e.to_string()))?;

    let result = PuzzleResult {
        puzzle,
        solution,
        difficulty: rated_difficulty,
    };
    serde_wasm_bindgen::to_value(&result).map_err(|e| JsError::new(&e.to_string()))
}

/// Solve `puzzle`, given in the shape of `generate_puzzle`'s `puzzle`.
///
/// Returns the solution in the shape of `generate_puzzle`'s `solution`, or
/// `null` when the puzzle has no solution or more than one. Throws when the
/// puzzle is malformed: a size outside 1..=9, a board or clue list of the
/// wrong length, or a value outside 1..=n. A host that receives a puzzle
/// without its solution (a daily puzzle from a server, or a puzzle shared in
/// a link) can get the solution here.
#[wasm_bindgen]
pub fn solve_puzzle(puzzle: JsValue) -> Result<JsValue, JsError> {
    let puzzle: Puzzle =
        serde_wasm_bindgen::from_value(puzzle).map_err(|e| JsError::new(&e.to_string()))?;
    // Deserializing skips the checks that `Board` and `Clues` make when they
    // are built, and the solvers index and shift by the puzzle's values.
    puzzle
        .validate()
        .map_err(|e| JsError::new(&e.to_string()))?;
    match unique_solution(&puzzle) {
        Some(solution) => {
            serde_wasm_bindgen::to_value(&solution).map_err(|e| JsError::new(&e.to_string()))
        }
        None => Ok(JsValue::NULL),
    }
}

#[derive(Serialize)]
struct HintResult {
    step: Step,
    candidates: Vec<Vec<Vec<u8>>>,
}

thread_local! {
    /// What the last calls of [`next_hint`] found out.
    static HINTS: RefCell<Hints> = RefCell::default();
}

/// Compute the next logical hint for the current board state.
///
/// `puzzle` carries the original clues, and has to have exactly one solution;
/// `board` is the user's current confirmed values (givens + user-placed
/// digits). `user_candidates` is an optional `n × n` grid of the values the
/// user has currently pencilled in — when provided, hints whose every
/// elimination is already reflected by the user's pencil marks are skipped so
/// the same hint isn't returned repeatedly. The function returns `null` when
/// no further logical step is available.
///
/// On a hard puzzle the first hint can take many times as long as those after
/// it, which go on from there. So a host should keep the instance of this
/// module, such as its web worker, from one hint to the next.
#[wasm_bindgen]
pub fn next_hint(
    puzzle: JsValue,
    board: JsValue,
    user_candidates: JsValue,
) -> Result<JsValue, JsError> {
    let puzzle: Puzzle =
        serde_wasm_bindgen::from_value(puzzle).map_err(|e| JsError::new(&e.to_string()))?;
    let board: Board =
        serde_wasm_bindgen::from_value(board).map_err(|e| JsError::new(&e.to_string()))?;
    let user_candidates: Option<Vec<Vec<Vec<u8>>>> =
        if user_candidates.is_undefined() || user_candidates.is_null() {
            None
        } else {
            Some(
                serde_wasm_bindgen::from_value(user_candidates)
                    .map_err(|e| JsError::new(&e.to_string()))?,
            )
        };

    // Taken out for the call, so that one that traps leaves nothing half done.
    let mut hints = HINTS.take();
    let next = hints.next(&puzzle, &board, user_candidates.as_deref());
    HINTS.set(hints);
    match next {
        Some((step, candidates)) => {
            let result = HintResult { step, candidates };
            serde_wasm_bindgen::to_value(&result).map_err(|e| JsError::new(&e.to_string()))
        }
        None => Ok(JsValue::NULL),
    }
}
