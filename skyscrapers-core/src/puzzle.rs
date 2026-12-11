use std::fmt;

use crate::{Board, Clues};

/// A puzzle consists of an initial board and clues.
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
pub struct Puzzle {
    pub board: Board,
    pub clues: Clues,
}

impl Puzzle {
    /// Checks that the puzzle is well formed: what [`Board::new_empty`],
    /// [`Clues::new_all_none`] and their setters guarantee (a size in
    /// `1..=9`, `n` rows of `n` cells, `n` clues on each side, values in
    /// `1..=n`), and a board and clues of the same size.
    ///
    /// Deserializing a puzzle (with the `serde` feature) skips those checks,
    /// and the solvers rely on them, so check a deserialized puzzle before
    /// solving it. A well-formed puzzle can still have no solution.
    pub fn validate(&self) -> Result<(), ValidationError> {
        self.board.validate()?;
        self.clues.validate()?;
        if self.board.n() != self.clues.n() {
            return Err(ValidationError::SizeMismatch {
                board: self.board.n(),
                clues: self.clues.n(),
            });
        }
        Ok(())
    }
}

/// Error returned by [`Puzzle::validate`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ValidationError {
    /// The size is out of the supported range (1..=9).
    InvalidSize(usize),
    /// The board and the clues have different sizes.
    SizeMismatch { board: usize, clues: usize },
    /// The board does not have `n` rows of `n` cells.
    BoardShape(usize),
    /// A side does not have `n` clues.
    CluesLength(usize),
    /// A cell value is out of range for the grid size.
    CellOutOfRange(u8, usize),
    /// A clue value is out of range for the grid size.
    ClueOutOfRange(u8, usize),
}

impl fmt::Display for ValidationError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidSize(n) => write!(f, "invalid grid size: {n}"),
            Self::SizeMismatch { board, clues } => {
                write!(f, "board size {board} does not match clue size {clues}")
            }
            Self::BoardShape(n) => write!(f, "board must have {n} rows of {n} cells"),
            Self::CluesLength(n) => write!(f, "each side must have {n} clues"),
            Self::CellOutOfRange(v, n) => write!(f, "cell value {v} out of range for n={n}"),
            Self::ClueOutOfRange(v, n) => write!(f, "clue value {v} out of range for n={n}"),
        }
    }
}

impl std::error::Error for ValidationError {}

fn format_clue(v: Option<u8>) -> char {
    match v {
        Some(v) => char::from(b'0' + v),
        None => '.',
    }
}

fn write_separator(f: &mut fmt::Formatter<'_>, n: usize) -> fmt::Result {
    write!(f, "  +")?;
    for _ in 0..n {
        write!(f, "--")?;
    }
    writeln!(f, "-+")
}

impl fmt::Display for Puzzle {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let n = self.board.n();

        // Top clues
        write!(f, "    ")?;
        for i in 0..n {
            if i > 0 {
                write!(f, " ")?;
            }
            write!(f, "{}", format_clue(self.clues.top(i)))?;
        }
        writeln!(f)?;

        write_separator(f, n)?;

        // Grid rows
        for r in 0..n {
            write!(f, "{} |", format_clue(self.clues.left(r)))?;
            for c in 0..n {
                write!(f, " {}", format_clue(self.board.get(r, c)))?;
            }
            writeln!(f, " | {}", format_clue(self.clues.right(r)))?;
        }

        write_separator(f, n)?;

        // Bottom clues
        write!(f, "    ")?;
        for i in 0..n {
            if i > 0 {
                write!(f, " ")?;
            }
            write!(f, "{}", format_clue(self.clues.bottom(i)))?;
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_accepts_well_formed_puzzle() {
        let mut board = Board::new_empty(4);
        board.set(1, 2, Some(4));
        let mut clues = Clues::new_all_none(4);
        clues.set_top(0, Some(1));
        clues.set_right(3, Some(4));
        assert_eq!(Puzzle { board, clues }.validate(), Ok(()));
    }

    #[test]
    fn validate_rejects_size_mismatch() {
        let puzzle = Puzzle {
            board: Board::new_empty(4),
            clues: Clues::new_all_none(5),
        };
        assert_eq!(
            puzzle.validate(),
            Err(ValidationError::SizeMismatch { board: 4, clues: 5 })
        );
    }
}
