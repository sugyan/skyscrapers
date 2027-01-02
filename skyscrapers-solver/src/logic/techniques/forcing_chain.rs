use std::ops::RangeInclusive;

use super::super::difficulty::{Action, Reason, Step, Technique};
use super::super::state::SolveState;
use super::{TechniqueResult, propagate, propagate_simple, propagate_with_simple_chain};

/// How many candidates a cell may have for SimpleForcingChain and
/// FullForcingChain to assume one of them. A cell with more of them takes more
/// tries, and a refuted one settles less.
const FEW: RangeInclusive<u32> = 2..=3;

/// Follows up an assumption. Returns false if that leads to a contradiction.
type Propagate = fn(&mut SolveState) -> bool;

/// SimpleForcingChain: assume a candidate value, propagate with NakedSingles + HiddenSingles only.
/// Human-traceable assumption chains.
pub(crate) fn apply_simple(state: &mut SolveState) -> TechniqueResult {
    refute_one(state, Technique::SimpleForcingChain, FEW, propagate_simple)
}

/// FullForcingChain: assume a candidate value, propagate with all techniques.
/// Only tried after SimpleForcingChain fails.
pub(crate) fn apply_full(state: &mut SolveState) -> TechniqueResult {
    refute_one(state, Technique::FullForcingChain, FEW, propagate)
}

/// The last resort, for a board on which no technique makes progress: take
/// the two techniques further.
///
/// First try the cells that they leave out, those with more candidates. If
/// that refutes nothing either, try every cell again, this time with
/// SimpleForcingChain as part of the propagation: an assumption inside the
/// assumption.
///
/// That can take seconds, so only hints do it. It would not change a rating:
/// a puzzle that needs it is Master in any case.
pub(crate) fn apply_last_resort(state: &mut SolveState) -> TechniqueResult {
    let n = state.n as u32;
    let many = FEW.end() + 1..=n;
    let any = *FEW.start()..=n;

    let searches: [(Technique, RangeInclusive<u32>, Propagate); 3] = [
        (
            Technique::SimpleForcingChain,
            many.clone(),
            propagate_simple,
        ),
        (Technique::FullForcingChain, many, propagate),
        (
            Technique::FullForcingChain,
            any,
            propagate_with_simple_chain,
        ),
    ];
    for (technique, counts, propagate) in searches {
        match refute_one(state, technique, counts, propagate) {
            TechniqueResult::NoProgress => continue,
            result => return result,
        }
    }
    TechniqueResult::NoProgress
}

/// Eliminate the first candidate that leads to a contradiction when
/// `propagate` follows it up. Looks at the cells whose number of candidates is
/// in `counts`, those with the fewest first.
fn refute_one(
    state: &mut SolveState,
    technique: Technique,
    counts: RangeInclusive<u32>,
    propagate: Propagate,
) -> TechniqueResult {
    let n = state.n;

    // Collect unassigned cells sorted by candidate count (ascending)
    let mut cells: Vec<(usize, usize, u32)> = Vec::new();
    for r in 0..n {
        for c in 0..n {
            let idx = r * n + c;
            if state.grid[idx].is_none() {
                let count = state.candidates[idx].count();
                if counts.contains(&count) {
                    cells.push((r, c, count));
                }
            }
        }
    }
    cells.sort_by_key(|&(_, _, count)| count);

    for &(r, c, _) in &cells {
        let idx = r * n + c;
        let candidates: Vec<u8> = state.candidates[idx].iter().collect();

        for &v in &candidates {
            let mut trial = state.clone();

            // Try assigning this candidate
            let contradiction = !trial.assign(r, c, v) || !propagate(&mut trial);

            if contradiction {
                // This candidate leads to contradiction — eliminate it
                if !state.eliminate(r, c, v) {
                    return TechniqueResult::Contradiction;
                }

                let actions = vec![Action::Eliminate {
                    row: r,
                    col: c,
                    value: v,
                }];

                return TechniqueResult::Progress(Step {
                    technique,
                    actions,
                    reason: Reason::ForcingChainElimination {
                        assumed_cell: (r, c),
                        assumed_value: v,
                    },
                });
            }
        }
    }

    TechniqueResult::NoProgress
}

#[cfg(test)]
mod tests {
    use skyscrapers_core::{Board, Clues, Puzzle};

    use super::super::super::difficulty::Technique;
    use super::super::super::state::SolveState;
    use super::super::{TECHNIQUES, TechniqueResult, propagate_with};
    use super::*;

    #[test]
    fn no_progress_on_empty_board() {
        let board = Board::new_empty(4);
        let clues = Clues::new_all_none(4);
        let puzzle = Puzzle { board, clues };
        let mut state = SolveState::new(&puzzle).unwrap();
        // No clues, so forcing chain cannot find contradictions
        assert!(matches!(
            apply_simple(&mut state),
            TechniqueResult::NoProgress
        ));
        assert!(matches!(
            apply_full(&mut state),
            TechniqueResult::NoProgress
        ));
        // Nor can the last resort, which does assume values in these cells.
        assert!(matches!(
            apply_last_resort(&mut state),
            TechniqueResult::NoProgress
        ));
    }

    #[test]
    fn eliminates_contradictory_candidate() {
        // n=4 puzzle where forcing chain can eliminate a candidate
        // seed=9 from the analysis: 0 givens, 5 clues
        //     2 . 2 2
        //   +---------+
        // . | . . . . | .
        // . | . . . . | .
        // 2 | . . . . | .
        // . | . . . . | .
        //   +---------+
        //     . . 2 .
        let board = Board::new_empty(4);
        let mut clues = Clues::new_all_none(4);
        clues.set_top(0, Some(2));
        clues.set_top(2, Some(2));
        clues.set_top(3, Some(2));
        clues.set_left(2, Some(2));
        clues.set_bottom(2, Some(2));
        let puzzle = Puzzle { board, clues };
        let mut state = SolveState::new(&puzzle).unwrap();

        // Run simpler techniques first to get to a state where forcing chain is needed
        if !propagate(&mut state) {
            panic!("Unexpected contradiction during propagation");
        }
        // Check if forcing chain can now make progress (try full propagation)
        let found_forcing_chain = match apply_full(&mut state) {
            TechniqueResult::Progress(step) => {
                assert!(matches!(
                    step.technique,
                    Technique::SimpleForcingChain | Technique::FullForcingChain
                ));
                assert!(!step.actions.is_empty());
                true
            }
            TechniqueResult::NoProgress => {
                // Propagation didn't help and forcing chain found nothing.
                // The state may already be fully reduced by other techniques.
                false
            }
            TechniqueResult::Contradiction => {
                panic!("Unexpected contradiction from forcing chain");
            }
        };
        // Either forcing chain fired, or the puzzle was solved without it
        assert!(
            found_forcing_chain || state.is_complete(),
            "Expected forcing chain to make progress or puzzle to be solved"
        );
    }

    #[test]
    fn last_resort_takes_the_simplest_way_that_works() {
        // The puzzle generated for n=5 seed=3611:
        //     . 2 2 . .
        //   +-----------+
        // . | . . . . . | 2
        // . | . . . . . | 3
        // 3 | . . . . . | .
        // . | . . . . . | .
        // 2 | . . . . . | .
        //   +-----------+
        //     3 . . 3 .
        let mut clues = Clues::new_all_none(5);
        clues.set_top(1, Some(2));
        clues.set_top(2, Some(2));
        clues.set_bottom(0, Some(3));
        clues.set_bottom(3, Some(3));
        clues.set_left(2, Some(3));
        clues.set_left(4, Some(2));
        clues.set_right(0, Some(2));
        clues.set_right(1, Some(3));
        let board = Board::new_empty(5);
        let mut state = SolveState::new(&Puzzle { board, clues }).unwrap();

        // The techniques get stuck on it twice. Both times there is a value to
        // rule out without a second assumption, in a cell that they leave
        // out, and the first time naked and hidden singles are enough for it.
        for technique in [Technique::SimpleForcingChain, Technique::FullForcingChain] {
            assert!(propagate_with(&mut state, TECHNIQUES));
            let before = state.clone();
            let TechniqueResult::Progress(step) = apply_last_resort(&mut state) else {
                panic!("expected {technique:?}");
            };
            assert_eq!(step.technique, technique);
            let Reason::ForcingChainElimination {
                assumed_cell: (r, c),
                ..
            } = step.reason
            else {
                panic!("unexpected reason: {:?}", step.reason);
            };
            assert!(before.candidates[before.idx(r, c)].count() > *FEW.end());
        }
        assert!(propagate_with(&mut state, TECHNIQUES) && state.is_complete());
    }
}
