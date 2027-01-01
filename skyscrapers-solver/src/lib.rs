#![doc = include_str!("../README.md")]

mod backtracking;
mod candidates;
pub mod logic;

pub use backtracking::BacktrackingSolver;
pub use logic::LogicSolver;
pub use logic::difficulty::Difficulty;
use skyscrapers_core::{Puzzle, Solution};

/// A solver that finds solutions to a Skyscrapers puzzle.
pub trait Solver {
    /// Returns up to `limit` solutions for the given puzzle.
    ///
    /// Stops searching as soon as `limit` solutions have been found.
    fn solve(&self, puzzle: &Puzzle, limit: usize) -> Vec<Solution>;
}

/// Returns the puzzle's solution if it has exactly one: `None` when it has
/// no solution or more than one.
///
/// Runs the logic solver first. Its deductions are all forced, so a solution
/// it reaches is the only one, and a contradiction it runs into proves that
/// there is none. Only a puzzle it gets stuck on goes to the backtracking
/// solver, which has no time limit: ruling out a second solution can take it
/// seconds on 8×8. The logic solver's last resort stays out of this, because
/// on a puzzle with several solutions it takes seconds to find nothing.
///
/// Expects a well-formed puzzle; check a deserialized one with
/// [`Puzzle::validate`] first.
pub fn unique_solution(puzzle: &Puzzle) -> Option<Solution> {
    let result = LogicSolver.solve_within(puzzle, Difficulty::Master);
    if let Some(solution) = result.solutions.into_iter().next() {
        return Some(solution);
    }
    if result.contradiction {
        return None;
    }
    // Two solutions are enough to tell that the puzzle has more than one.
    let mut solutions = BacktrackingSolver.solve(puzzle, 2);
    if solutions.len() == 1 {
        solutions.pop()
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc;
    use std::thread;
    use std::time::Duration;

    use skyscrapers_core::{Board, Clues};

    use super::*;

    #[test]
    fn unique_solution_from_logic_solver() {
        let sol = Solution::new(
            4,
            vec![
                vec![2, 1, 4, 3],
                vec![3, 4, 1, 2],
                vec![4, 3, 2, 1],
                vec![1, 2, 3, 4],
            ],
        );
        let puzzle = Puzzle {
            board: Board::new_empty(4),
            clues: Clues::from_solution(&sol),
        };
        assert_eq!(LogicSolver.solve(&puzzle, 1), vec![sol.clone()]);
        assert_eq!(unique_solution(&puzzle), Some(sol));
    }

    #[test]
    fn unique_solution_searches_when_logic_solver_gets_stuck() {
        // Generated with n=5, seed=159: it has one solution, but the logic
        // solver gets stuck on it without its last resort.
        let mut clues = Clues::new_all_none(5);
        clues.set_top(1, Some(3));
        clues.set_top(2, Some(4));
        clues.set_bottom(0, Some(3));
        clues.set_left(3, Some(2));
        clues.set_right(0, Some(2));
        clues.set_right(1, Some(2));
        clues.set_right(4, Some(2));
        let puzzle = Puzzle {
            board: Board::new_empty(5),
            clues,
        };
        let result = LogicSolver.solve_within(&puzzle, Difficulty::Master);
        assert!(result.solutions.is_empty() && !result.contradiction);

        let sol = Solution::new(
            5,
            vec![
                vec![5, 2, 1, 3, 4],
                vec![4, 1, 2, 5, 3],
                vec![1, 3, 4, 2, 5],
                vec![2, 5, 3, 4, 1],
                vec![3, 4, 5, 1, 2],
            ],
        );
        assert_eq!(unique_solution(&puzzle), Some(sol));
    }

    #[test]
    fn unique_solution_is_none_with_several_solutions() {
        let puzzle = Puzzle {
            board: Board::new_empty(4),
            clues: Clues::new_all_none(4),
        };
        assert_eq!(unique_solution(&puzzle), None);
    }

    #[test]
    fn unique_solution_does_not_search_when_logic_solver_finds_contradiction() {
        // The top clue 2 over a 1 forces a 7 below it, and row 1 already has
        // its 7. The backtracking solver ran for more than 20 seconds on this
        // puzzle in a release build without finishing, so fail rather than
        // hang if it is reached.
        let mut board = Board::new_empty(7);
        board.set(0, 0, Some(1));
        board.set(1, 3, Some(7));
        let mut clues = Clues::new_all_none(7);
        clues.set_top(0, Some(2));
        let puzzle = Puzzle { board, clues };

        let (tx, rx) = mpsc::channel();
        thread::spawn(move || {
            let _ = tx.send(unique_solution(&puzzle));
        });
        let result = rx
            .recv_timeout(Duration::from_secs(10))
            .expect("searched a puzzle the logic solver proved has no solution");
        assert_eq!(result, None);
    }
}
