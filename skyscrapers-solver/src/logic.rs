// Only compiled when the `analysis-hooks` feature is enabled, so production
// builds (CLI / wasm) neither see this analysis-specific surface in the
// public API nor pay any cost for it. Call sites in `techniques::` are
// `cfg`-gated to match.
#[cfg(feature = "analysis-hooks")]
pub mod analysis_hooks;
#[cfg(feature = "analysis-hooks")]
pub mod bottleneck;
pub mod difficulty;
mod state;
mod techniques;

use skyscrapers_core::{Board, Clues, Puzzle, Solution};

use crate::Solver;
use difficulty::{Action, Difficulty, Reason, Step, Technique};
use state::SolveState;
use techniques::{TechniqueResult, apply_next_technique, forcing_chain};

/// Result of solving with the logic solver.
pub struct SolveResult {
    pub solutions: Vec<Solution>,
    pub difficulty: Option<Difficulty>,
    pub steps: Vec<Step>,
    /// Whether the solve ran into a contradiction, which proves that the
    /// puzzle has no solution: every deduction is forced. `false` when the
    /// puzzle was solved, or when the solver got stuck without deciding.
    pub contradiction: bool,
}

/// A solver that uses human-like logical techniques.
///
/// Applies techniques in order of difficulty. Does not use backtracking;
/// if no technique can make progress, the puzzle is reported as unsolved.
pub struct LogicSolver;

impl LogicSolver {
    /// Solve the puzzle and return solutions, difficulty, and steps.
    ///
    /// The logic solver never branches, so it returns either 0 or 1 solution.
    /// `limit == 0` is the only value that short-circuits to an empty result;
    /// any positive `limit` runs the full solve. The parameter exists for
    /// [`Solver`] trait compatibility with [`BacktrackingSolver`](crate::BacktrackingSolver).
    pub fn solve_with_difficulty(&self, puzzle: &Puzzle, limit: usize) -> SolveResult {
        if limit == 0 {
            return SolveResult {
                solutions: Vec::new(),
                difficulty: None,
                steps: Vec::new(),
                contradiction: false,
            };
        }
        self.solve_within(puzzle, Difficulty::Master)
    }

    /// Solve the puzzle with the techniques of `max` and the easier tiers
    /// only, and get stuck where it needs a harder one.
    ///
    /// Tells faster than a rating whether a puzzle is too hard. The steps are
    /// those of [`Self::solve_with_difficulty`] as far as they go, so a puzzle
    /// solved here has the same rating there.
    pub fn solve_within(&self, puzzle: &Puzzle, max: Difficulty) -> SolveResult {
        let Some(mut state) = SolveState::new(puzzle) else {
            return SolveResult {
                solutions: Vec::new(),
                difficulty: None,
                steps: Vec::new(),
                contradiction: true,
            };
        };
        let init_steps = std::mem::take(&mut state.init_steps);

        // Seed the trace with init-time CluePruning Steps so downstream
        // NakedSingles placements have a visible antecedent, but do NOT
        // promote `max_technique` from them — init pruning runs
        // unconditionally from clue geometry and its work is implicit in
        // the puzzle's starting state. Difficulty stays driven purely by
        // the techniques the solve loop actually needs from here.
        let mut steps = init_steps;
        let mut max_technique: Option<Technique> = None;

        loop {
            // Check if already complete (initial board values + propagation may solve it)
            if state.is_complete() {
                if state.verify_clues() {
                    return SolveResult {
                        solutions: vec![state.to_solution()],
                        difficulty: Some(
                            max_technique.map_or(Difficulty::Easy, |t| t.difficulty()),
                        ),
                        steps,
                        contradiction: false,
                    };
                } else {
                    // Grid is complete but violates clues — contradiction
                    return SolveResult {
                        solutions: Vec::new(),
                        difficulty: None,
                        steps,
                        contradiction: true,
                    };
                }
            }

            match apply_next_technique(&mut state, max) {
                TechniqueResult::Progress(step) => {
                    let technique = step.technique;
                    steps.push(step);
                    // Rank by difficulty *tier*, not by the `Technique`
                    // enum's declaration order — the enum is not sorted by
                    // difficulty (e.g. `AlsXz` = Expert is declared before
                    // `SimplePermutation` = Hard), so an Ord comparison would
                    // let a lower-tier technique mask a higher-tier one.
                    match max_technique {
                        Some(current) if technique.difficulty() > current.difficulty() => {
                            max_technique = Some(technique);
                        }
                        None => {
                            max_technique = Some(technique);
                        }
                        _ => {}
                    }
                }
                TechniqueResult::Contradiction => {
                    return SolveResult {
                        solutions: Vec::new(),
                        difficulty: None,
                        steps,
                        contradiction: true,
                    };
                }
                TechniqueResult::NoProgress => {
                    // Stuck — no technique up to `max` gets any further
                    return SolveResult {
                        solutions: Vec::new(),
                        difficulty: None,
                        steps,
                        contradiction: false,
                    };
                }
            }
        }
    }

    /// Get the next logical step from the current board state (for hints).
    pub fn next_step(&self, puzzle: &Puzzle, board: &Board) -> Option<Step> {
        self.next_step_with_candidates(puzzle, board, None)
            .map(|(step, _)| step)
    }

    /// A single hint, without what earlier ones found out. See [`Hints::next`].
    pub fn next_step_with_candidates(
        &self,
        puzzle: &Puzzle,
        board: &Board,
        user_candidates: Option<&[Vec<Vec<u8>>]>,
    ) -> Option<(Step, Vec<Vec<Vec<u8>>>)> {
        Hints::default().next(puzzle, board, user_candidates)
    }
}

/// The hints for a puzzle, one after the other.
///
/// Remembers the steps that led to the last hint and goes on from there, since
/// working them out again can take many times as long as the next one. Where
/// the board or the pencil marks no longer have what followed from a step,
/// after an undo for example, it goes back to the step before. Another puzzle
/// makes it start over.
#[derive(Default)]
pub struct Hints {
    clues: Option<Clues>,
    found: Vec<Found>,
}

/// A step on the way to an earlier hint.
struct Found {
    /// The user's values that the step rests on, next to the clues and the
    /// steps before it.
    board: Board,
    step: Step,
    /// The solver's state after the step.
    state: SolveState,
}

impl Found {
    /// Whether `board` still has all the values that the step rests on.
    fn holds_on(&self, board: &Board) -> bool {
        let n = board.n();
        (0..n).all(|r| {
            (0..n).all(|c| {
                let value = self.board.get(r, c);
                value.is_none() || value == board.get(r, c)
            })
        })
    }
}

impl Hints {
    /// The next logical step for `board`, the user's values including the
    /// givens, with the solver's candidates at the moment the step was
    /// produced.
    ///
    /// Where no technique makes progress, a last resort takes the two forcing
    /// chains further ([`LogicSolver::solve_with_difficulty`] gets stuck
    /// there), and reports what it rules out as theirs. `puzzle` has to have
    /// exactly one solution. With several, there is no way to the end, and it
    /// can take minutes to find that out.
    ///
    /// The candidate grid is `n × n`; each cell lists the values the solver
    /// considers possible there. Hint UIs use this to compare against the
    /// user's pencil marks and surface missing/extra candidates.
    ///
    /// `user_candidates` is an optional `n × n` grid of the values the user
    /// has currently pencilled in. When supplied, steps whose every
    /// elimination action is already absorbed by the user's pencil marks
    /// (i.e. the eliminated value is absent from a non-empty user candidate
    /// set) are skipped — the solver still applies them internally so its
    /// state advances, but they are not surfaced as hints. This prevents
    /// the same hint from being returned over and over after the user has
    /// already synced or applied it. User candidates are used purely as a
    /// filter; they never feed back into the solver's deductions, so wrong
    /// pencil marks cannot poison the reasoning.
    pub fn next(
        &mut self,
        puzzle: &Puzzle,
        board: &Board,
        user_candidates: Option<&[Vec<Vec<u8>>]>,
    ) -> Option<(Step, Vec<Vec<Vec<u8>>>)> {
        if self.clues.as_ref() != Some(&puzzle.clues) {
            self.clues = Some(puzzle.clues.clone());
            self.found.clear();
        }

        let mut state = SolveState::new(&Puzzle {
            board: board.clone(),
            clues: puzzle.clues.clone(),
        })?;

        // Walk init-time CluePruning steps first, then place the cells they
        // settled, then drive the solve loop. For each produced step, skip
        // it if every action is already absorbed by the user's board and
        // pencil marks; the state has still been mutated.
        for step in std::mem::take(&mut state.init_steps) {
            if !is_step_absorbed(&step, board, user_candidates) {
                let candidates = state.candidates_snapshot();
                return Some((step, candidates));
            }
        }

        if let Some(step) = next_init_placement(&state, board) {
            let candidates = state.candidates_snapshot();
            return Some((step, candidates));
        }

        // Go on from the last step that is known already and that the user has
        // carried out.
        let done = self
            .found
            .iter()
            .take_while(|found| {
                found.holds_on(board) && is_step_absorbed(&found.step, board, user_candidates)
            })
            .count();
        if let Some(next) = self.found.get(done) {
            // On the same board, the loop would only find the same step again.
            if next.board == *board {
                return Some((next.step.clone(), next.state.candidates_snapshot()));
            }
        }
        self.found.truncate(done);
        if let Some(last) = self.found.last() {
            // That fails on a wrong value, which contradicts what the steps
            // ruled out. Then the loop starts over, and runs into it.
            let mut later = last.state.clone();
            if later.assign_board(board) {
                state = later;
            }
        }

        loop {
            let result = match apply_next_technique(&mut state, Difficulty::Master) {
                TechniqueResult::NoProgress => forcing_chain::apply_last_resort(&mut state),
                result => result,
            };
            let TechniqueResult::Progress(step) = result else {
                return None;
            };
            self.found.push(Found {
                board: board.clone(),
                step: step.clone(),
                state: state.clone(),
            });
            if !is_step_absorbed(&step, board, user_candidates) {
                let candidates = state.candidates_snapshot();
                return Some((step, candidates));
            }
        }
    }
}

/// The first cell that is still open on `board` but that [`SolveState::new`]
/// has already assigned, as a step that places it.
///
/// `new` assigns the cells that CluePruning leaves with one candidate without
/// recording a step, and the solve loop skips assigned cells, so no technique
/// would ever offer them. It assigns them in this same order, and one may rest
/// on another before it: by the time a cell comes up here, the user has the
/// earlier ones on the board and sees one candidate left.
///
/// Only meaningful on a `state` that no technique has been applied to yet.
fn next_init_placement(state: &SolveState, board: &Board) -> Option<Step> {
    for row in 0..state.n {
        for col in 0..state.n {
            if let (Some(value), None) = (state.grid[state.idx(row, col)], board.get(row, col)) {
                return Some(Step {
                    technique: Technique::NakedSingles,
                    actions: vec![Action::Place { row, col, value }],
                    reason: Reason::SingleCandidate { row, col },
                });
            }
        }
    }
    None
}

/// True iff every action in `step` is already reflected by the user's state.
///
/// A `Place` action is absorbed when the board has the value, which is only
/// so for a step from an earlier hint: a filled cell gets no new one. An
/// `Eliminate` action is absorbed when the cell is filled, or when the
/// value is missing from a *non-empty* user candidate set (an empty user
/// candidate set means "no pencil marks yet", which we cannot interpret as
/// an absorption).
fn is_step_absorbed(step: &Step, board: &Board, user_candidates: Option<&[Vec<Vec<u8>>]>) -> bool {
    let Some(uc) = user_candidates else {
        return false;
    };
    if step.actions.is_empty() {
        return false;
    }
    step.actions.iter().all(|action| match *action {
        Action::Place { row, col, value } => board.get(row, col) == Some(value),
        Action::Eliminate { row, col, value } => {
            if board.get(row, col).is_some() {
                return true;
            }
            let cell = &uc[row][col];
            !cell.is_empty() && !cell.contains(&value)
        }
    })
}

impl Solver for LogicSolver {
    fn solve(&self, puzzle: &Puzzle, limit: usize) -> Vec<Solution> {
        self.solve_with_difficulty(puzzle, limit).solutions
    }
}

#[cfg(test)]
mod tests {
    use skyscrapers_core::{Board, Clues, Puzzle, Solution};

    use super::*;
    use crate::BacktrackingSolver;

    #[test]
    fn solve_full_board() {
        let sol = Solution::new(
            4,
            vec![
                vec![2, 1, 4, 3],
                vec![3, 4, 1, 2],
                vec![4, 3, 2, 1],
                vec![1, 2, 3, 4],
            ],
        );
        let clues = Clues::from_solution(&sol);
        let mut board = Board::new_empty(4);
        for r in 0..4 {
            for c in 0..4 {
                board.set(r, c, Some(sol.get(r, c)));
            }
        }
        let puzzle = Puzzle { board, clues };
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1);
        assert_eq!(result.solutions[0], sol);
        assert!(!result.contradiction);
    }

    #[test]
    fn solve_empty_returns_empty_when_stuck() {
        // Empty board with no clues — logic solver cannot solve
        let board = Board::new_empty(4);
        let clues = Clues::new_all_none(4);
        let puzzle = Puzzle { board, clues };
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert!(result.solutions.is_empty());
        // Stuck, which says nothing about whether a solution exists.
        assert!(!result.contradiction);
    }

    #[test]
    fn solve_near_complete_with_naked_singles() {
        // Board missing only a few cells, solvable by naked singles alone
        let sol = Solution::new(
            4,
            vec![
                vec![2, 1, 4, 3],
                vec![3, 4, 1, 2],
                vec![4, 3, 2, 1],
                vec![1, 2, 3, 4],
            ],
        );
        let mut board = Board::new_empty(4);
        // Fill all but last column
        for r in 0..4 {
            for c in 0..3 {
                board.set(r, c, Some(sol.get(r, c)));
            }
        }
        let clues = Clues::new_all_none(4);
        let puzzle = Puzzle { board, clues };
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1);
        assert_eq!(result.solutions[0], sol);
        assert_eq!(result.difficulty, Some(Difficulty::Easy));
    }

    #[test]
    fn solve_with_hidden_singles() {
        // Place values so that hidden singles are needed:
        // col 0 is fully determined, cols 1-3 have gaps requiring hidden singles
        let sol = Solution::new(
            4,
            vec![
                vec![2, 1, 4, 3],
                vec![3, 4, 1, 2],
                vec![4, 3, 2, 1],
                vec![1, 2, 3, 4],
            ],
        );
        let mut board = Board::new_empty(4);
        // Fill column 0 and some diagonal cells to create hidden single opportunities
        for r in 0..4 {
            board.set(r, 0, Some(sol.get(r, 0)));
        }
        // Add enough to force unique solution via hidden singles
        board.set(0, 1, Some(1));
        board.set(1, 1, Some(4));
        board.set(2, 2, Some(2));
        board.set(3, 3, Some(4));
        let clues = Clues::new_all_none(4);
        let puzzle = Puzzle { board, clues };
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1);
        assert_eq!(result.solutions[0], sol);
    }

    #[test]
    fn solve_with_difficulty_reports_easy() {
        // A near-complete board solved entirely during init (propagation)
        // should report Easy difficulty
        let sol = Solution::new(
            4,
            vec![
                vec![2, 1, 4, 3],
                vec![3, 4, 1, 2],
                vec![4, 3, 2, 1],
                vec![1, 2, 3, 4],
            ],
        );
        let mut board = Board::new_empty(4);
        for r in 0..4 {
            for c in 0..3 {
                board.set(r, c, Some(sol.get(r, c)));
            }
        }
        let clues = Clues::new_all_none(4);
        let puzzle = Puzzle { board, clues };
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1);
        // Solved during init (no explicit steps), but still Easy
        assert_eq!(result.difficulty, Some(Difficulty::Easy));
    }

    /// Helper to build a puzzle from clue specification.
    fn build_puzzle_with_clues(
        n: usize,
        givens: &[(usize, usize, u8)],
        top: &[(usize, u8)],
        bottom: &[(usize, u8)],
        left: &[(usize, u8)],
        right: &[(usize, u8)],
    ) -> Puzzle {
        let mut board = Board::new_empty(n);
        for &(r, c, v) in givens {
            board.set(r, c, Some(v));
        }
        let mut clues = Clues::new_all_none(n);
        for &(i, v) in top {
            clues.set_top(i, Some(v));
        }
        for &(i, v) in bottom {
            clues.set_bottom(i, Some(v));
        }
        for &(i, v) in left {
            clues.set_left(i, Some(v));
        }
        for &(i, v) in right {
            clues.set_right(i, Some(v));
        }
        Puzzle { board, clues }
    }

    #[test]
    fn solve_n4_seed9_with_forcing_chain() {
        // n=4, seed=9: 0 givens, clues: top=[2,_,2,2], left=[_,_,2,_], bottom=[_,_,2,_]
        // Requires FullForcingChain (Master) because SimpleForcingChain's basic propagation
        // (NakedSingles + HiddenSingles only) is insufficient to detect contradictions.
        let puzzle =
            build_puzzle_with_clues(4, &[], &[(0, 2), (2, 2), (3, 2)], &[(2, 2)], &[(2, 2)], &[]);
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1, "n=4 seed=9 should be solvable");
        assert_eq!(result.difficulty, Some(Difficulty::Master));
    }

    #[test]
    fn solve_n4_seed13() {
        // n=4, seed=13: 2 givens, clues: top=[_,2,_,_], left=[_,_,1,_], bottom=[_,_,_,2]
        // givens: (2,1)=2, (3,0)=1
        // Hardest technique is single-clue permutation enumeration on lines
        // with ≤3 free cells, which is classified as `SimplePermutation` (Hard).
        let puzzle = build_puzzle_with_clues(
            4,
            &[(2, 1, 2), (3, 0, 1)],
            &[(1, 2)],
            &[(3, 2)],
            &[(2, 1)],
            &[],
        );
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1, "n=4 seed=13 should be solvable");
        assert_eq!(result.difficulty, Some(Difficulty::Hard));
    }

    #[test]
    fn solve_n4_seed20260506_uses_xy_chain_at_hard() {
        // The puzzle generated for n=4 seed=20260506 difficulty=hard.
        // Clues: top=[_,4,1,_], left=[_,1,_,_], right=[_,_,_,3].
        // The mid-solve state has bivalue cells forming an XY-Chain that
        // eliminates a candidate; without XYChain, this puzzle requires
        // ALS-XZ (Expert) or ForcingChain (Master).
        let puzzle = build_puzzle_with_clues(4, &[], &[(1, 4), (2, 1)], &[], &[(1, 1)], &[(3, 3)]);
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1, "puzzle should solve");
        assert_eq!(result.difficulty, Some(Difficulty::Hard));
        assert!(
            result
                .steps
                .iter()
                .any(|s| s.technique == Technique::XyChain),
            "expected an XyChain step, got: {:?}",
            result.steps.iter().map(|s| s.technique).collect::<Vec<_>>()
        );
    }

    #[test]
    fn solve_n4_seed15() {
        // n=4, seed=15: 0 givens, clues: left=[_,2,_,3], right=[_,_,3,1], bottom=[3,_,_,_]
        // Hardest technique is single-clue permutation enumeration on lines
        // with ≤3 free cells, which is classified as `SimplePermutation` (Hard).
        let puzzle =
            build_puzzle_with_clues(4, &[], &[], &[(0, 3)], &[(1, 2), (3, 3)], &[(2, 3), (3, 1)]);
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert_eq!(result.solutions.len(), 1, "n=4 seed=15 should be solvable");
        assert_eq!(result.difficulty, Some(Difficulty::Hard));
    }

    #[test]
    fn solve_reports_contradiction_when_puzzle_has_no_solution() {
        // The top clue 2 over a 1 forces a 4 below it, and row 1 already has
        // its 4.
        let puzzle = build_puzzle_with_clues(4, &[(0, 0, 1), (1, 3, 4)], &[(0, 2)], &[], &[], &[]);
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert!(result.solutions.is_empty());
        assert!(result.contradiction);

        // Givens that repeat a value in a row fail before any technique runs.
        let puzzle = build_puzzle_with_clues(4, &[(0, 0, 2), (0, 3, 2)], &[], &[], &[], &[]);
        let result = LogicSolver.solve_with_difficulty(&puzzle, 1);
        assert!(result.solutions.is_empty());
        assert!(result.contradiction);
    }

    #[test]
    fn next_step_returns_hint() {
        // Board with a hidden single available
        let mut board = Board::new_empty(4);
        // Place values so that 4 in row 0 can only go at col 2 (hidden single)
        board.set(1, 0, Some(3));
        board.set(1, 1, Some(4));
        board.set(2, 0, Some(4));
        board.set(3, 0, Some(1));
        board.set(3, 3, Some(4));
        let clues = Clues::new_all_none(4);
        let puzzle = Puzzle {
            board: board.clone(),
            clues,
        };

        let step = LogicSolver.next_step(&puzzle, &board);
        assert!(step.is_some());
        let step = step.unwrap();
        assert!(!step.actions.is_empty());
    }

    #[test]
    fn next_step_returns_init_clue_pruning_before_solve_loop() {
        // A pristine board with an actionable clue (Left=5 on n=5 saturates
        // Row 0). The hint should surface CluePruning first, not skip ahead
        // to a HiddenSingle derived from the hydrated state.
        let board = Board::new_empty(5);
        let mut clues = Clues::new_all_none(5);
        clues.set_left(0, Some(5));
        let puzzle = Puzzle {
            board: board.clone(),
            clues,
        };

        let step = LogicSolver.next_step(&puzzle, &board).unwrap();
        assert_eq!(step.technique, Technique::CluePruning);
        assert!(matches!(
            step.reason,
            difficulty::Reason::InitialClueConstraint { .. }
        ));
    }

    #[test]
    fn absorbed_init_step_is_skipped() {
        // Same setup as the previous test: Left=5 on a 5×5 prunes Row 0
        // into the strictly ascending sequence 1..=5. Once the user has
        // pencilled in those exact candidates for Row 0, the CluePruning
        // step's eliminations are all "absorbed" — calling the hint API
        // again should look past this absorbed init step and place the
        // first of the cells it left with one candidate.
        let board = Board::new_empty(5);
        let mut clues = Clues::new_all_none(5);
        clues.set_left(0, Some(5));
        let puzzle = Puzzle {
            board: board.clone(),
            clues,
        };

        // Mirror the post-CluePruning candidates the user would Sync into.
        // Row 0 is forced into the strictly ascending sequence 1..=5; peers
        // in each column lose the corresponding value via propagation.
        let user_candidates: Vec<Vec<Vec<u8>>> = (0..5)
            .map(|r| {
                (0..5)
                    .map(|c| {
                        let v = (c as u8) + 1;
                        if r == 0 {
                            vec![v]
                        } else {
                            (1..=5).filter(|&x| x != v).collect()
                        }
                    })
                    .collect()
            })
            .collect();

        let (step, _) = LogicSolver
            .next_step_with_candidates(&puzzle, &board, Some(&user_candidates))
            .unwrap();

        assert_eq!(
            step,
            Step {
                technique: Technique::NakedSingles,
                actions: vec![Action::Place {
                    row: 0,
                    col: 0,
                    value: 1,
                }],
                reason: Reason::SingleCandidate { row: 0, col: 0 },
            }
        );
    }

    fn all_marks(n: usize) -> Vec<Vec<Vec<u8>>> {
        vec![vec![(1..=n as u8).collect(); n]; n]
    }

    /// A board and its pencil marks, and the hint for them.
    type Asked = (Board, Vec<Vec<Vec<u8>>>, (Step, Vec<Vec<Vec<u8>>>));

    /// Play `puzzle` by applying one hint after the other for as long as there
    /// is one, which has to be until the board is full.
    fn play_hints(hints: &mut Hints, puzzle: &Puzzle, mut marks: Vec<Vec<Vec<u8>>>) -> Vec<Asked> {
        let n = puzzle.board.n();
        let mut board = puzzle.board.clone();
        let mut asked = Vec::new();

        loop {
            // Like the web app, leave out the marks that a placed value in
            // the same row or column rules out.
            for (r, row) in marks.iter_mut().enumerate() {
                for (c, cell) in row.iter_mut().enumerate() {
                    cell.retain(|&v| {
                        (0..n).all(|i| board.get(r, i) != Some(v) && board.get(i, c) != Some(v))
                    });
                }
            }
            let Some(hint) = hints.next(puzzle, &board, Some(&marks)) else {
                break;
            };
            let (step, _) = &hint;
            if let Reason::SingleCandidate { row, col } = step.reason {
                assert_eq!(marks[row][col].len(), 1, "marks at ({row},{col})");
            }
            asked.push((board.clone(), marks.clone(), hint.clone()));
            for action in &step.actions {
                match *action {
                    Action::Place { row, col, value } => board.set(row, col, Some(value)),
                    Action::Eliminate { row, col, value } => {
                        marks[row][col].retain(|&v| v != value);
                    }
                }
            }
            // Each hint places a value or takes out a mark.
            assert!(asked.len() <= n * n * n, "the hints go round in circles");
        }

        let solutions = BacktrackingSolver.solve(puzzle, 2);
        assert_eq!(solutions.len(), 1);
        for r in 0..n {
            for c in 0..n {
                let value = solutions[0].get(r, c);
                assert_eq!(board.get(r, c), Some(value), "({r},{c})");
            }
        }
        asked
    }

    #[test]
    fn hints_alone_finish_a_puzzle() {
        // Before any technique runs, these clues settle col 2, (0,3) and
        // row 1, and those in turn settle (2,3) and (3,3). Hints have to
        // place these ten cells too, and before the rest, which are naked
        // singles only once these are on the board.
        let puzzle = build_puzzle_with_clues(4, &[], &[(2, 4), (3, 1)], &[], &[], &[(1, 4)]);
        play_hints(&mut Hints::default(), &puzzle, all_marks(4));
    }

    /// Two generated puzzles that only the last resort gets through. Between
    /// them they need all it has: assumptions in the cells that the
    /// techniques leave out, with both ways to follow them up, for n=5
    /// seed=3611, and an assumption inside an assumption for n=5 seed=159.
    fn puzzles_beyond_the_techniques() -> [Puzzle; 2] {
        [
            build_puzzle_with_clues(
                5,
                &[],
                &[(1, 2), (2, 2)],
                &[(0, 3), (3, 3)],
                &[(2, 3), (4, 2)],
                &[(0, 2), (1, 3)],
            ),
            build_puzzle_with_clues(
                5,
                &[],
                &[(1, 3), (2, 4)],
                &[(0, 3)],
                &[(3, 2)],
                &[(0, 2), (1, 2), (4, 2)],
            ),
        ]
    }

    #[test]
    fn hints_finish_a_puzzle_that_the_techniques_get_stuck_on() {
        // The same hints for both, one after the other.
        let mut hints = Hints::default();
        for puzzle in puzzles_beyond_the_techniques() {
            let stuck = LogicSolver.solve_with_difficulty(&puzzle, 1);
            assert!(stuck.solutions.is_empty() && !stuck.contradiction);
            play_hints(&mut hints, &puzzle, all_marks(5));
        }
    }

    #[test]
    fn hints_go_back_and_forth_with_the_board() {
        for puzzle in puzzles_beyond_the_techniques() {
            let mut hints = Hints::default();
            let asked = play_hints(&mut hints, &puzzle, all_marks(5));
            let found = hints.found.len();

            // Undo everything and redo it. Each board gets the same hint as
            // before, from the steps that are there already.
            for (board, marks, hint) in asked.iter().rev().chain(&asked) {
                let again = hints.next(&puzzle, board, Some(marks));
                assert_eq!(again.as_ref(), Some(hint));
                assert_eq!(hints.found.len(), found);
            }
        }
    }

    #[test]
    fn hints_forget_what_followed_from_a_value_that_is_gone() {
        for puzzle in puzzles_beyond_the_techniques() {
            // Hints lead to the end from a value that the user has entered.
            let solution = &BacktrackingSolver.solve(&puzzle, 2)[0];
            let mut start = puzzle.clone();
            start.board.set(0, 0, Some(solution.get(0, 0)));
            let mut hints = Hints::default();
            let asked = play_hints(&mut hints, &start, all_marks(5));

            // Without that value again, the next one has to be for its cell.
            let (mut board, marks, (last, _)) = asked.last().unwrap().clone();
            for action in last.actions {
                if let Action::Place { row, col, value } = action {
                    board.set(row, col, Some(value));
                }
            }
            board.set(0, 0, None);
            let (step, _) = hints.next(&puzzle, &board, Some(&marks)).unwrap();
            assert_eq!(step.reason, Reason::SingleCandidate { row: 0, col: 0 });
        }
    }

    #[test]
    fn hints_start_over_on_a_value_that_they_ruled_out() {
        for puzzle in puzzles_beyond_the_techniques() {
            let mut hints = Hints::default();
            for (mut board, marks, hint) in play_hints(&mut hints, &puzzle, all_marks(5)) {
                // The wrong values before, taken back by now, make no
                // difference.
                let again = hints.next(&puzzle, &board, Some(&marks));
                assert_eq!(again.as_ref(), Some(&hint));

                if let Reason::ForcingChainElimination {
                    assumed_cell: (r, c),
                    assumed_value,
                } = hint.0.reason
                {
                    board.set(r, c, Some(assumed_value));
                    assert_eq!(
                        hints.next(&puzzle, &board, Some(&marks)),
                        LogicSolver.next_step_with_candidates(&puzzle, &board, Some(&marks)),
                    );
                }
            }
        }
    }

    #[test]
    fn solve_within_stops_at_the_tier() {
        // The n=4 seed=13 puzzle from above, which is Hard.
        let puzzle = build_puzzle_with_clues(
            4,
            &[(2, 1, 2), (3, 0, 1)],
            &[(1, 2)],
            &[(3, 2)],
            &[(2, 1)],
            &[],
        );
        let full = LogicSolver.solve_with_difficulty(&puzzle, 1);

        let hard = LogicSolver.solve_within(&puzzle, Difficulty::Hard);
        assert_eq!(hard.difficulty, Some(Difficulty::Hard));
        assert_eq!(hard.solutions, full.solutions);
        assert_eq!(hard.steps, full.steps);

        let medium = LogicSolver.solve_within(&puzzle, Difficulty::Medium);
        assert_eq!(medium.difficulty, None);
        assert!(medium.solutions.is_empty() && !medium.contradiction);
        assert!(full.steps.starts_with(&medium.steps));
        assert!(medium.steps.len() < full.steps.len());
    }
}
