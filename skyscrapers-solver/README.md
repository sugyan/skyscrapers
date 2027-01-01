# skyscrapers-solver

Solver for Skyscrapers puzzles. Provides the `Solver` trait with two implementations: a backtracking solver for fast uniqueness verification and a logic solver that uses human-like techniques for difficulty rating.

## Solver implementations

### BacktrackingSolver

Backtracking solver with constraint propagation and MRV (Minimum Remaining Values) heuristic. Used by the generator to verify solution uniqueness. Fast for grid sizes n<=7.

### LogicSolver

Applies human-traceable techniques in order of difficulty. Does not use backtracking. Returns the difficulty rating based on the hardest technique required. Every deduction is forced, so a solution it reaches is the only one, and a contradiction it runs into (`SolveResult::contradiction`) proves that the puzzle has no solution.

Where no technique makes progress, a last resort takes the two forcing chains further: to the cells with more candidates, and then to an assumption inside the assumption. Its steps count as forcing chains, so a puzzle that needs it rates Master. A puzzle that it can't finish either is reported as unsolved.

`solve_within(&puzzle, max)` only uses the techniques up to the difficulty `max`, without the last resort. That tells faster than a rating whether a puzzle is too hard.

#### Techniques (in application order)

| Technique | Difficulty | Description |
|---|---|---|
| NakedSingles | Easy | Cell with only one candidate remaining |
| HiddenSingles | Easy | Value that fits only one cell in a row/column |
| CluePruning | Medium | Initial candidate reduction from edge clues |
| VisibilityAnalysis | Medium | Clue visibility count forces a monotonic prefix |
| NakedSets | Hard | k cells in a line sharing exactly k candidates |
| XWing / Swordfish | Hard | Fish pattern elimination (k=2, k=3) |
| PrefixPermutation | Hard | Forward (prefix-only) visibility: cells up to the target fix how many buildings are visible so far, ruling out values that make the clue unreachable |
| ALS-XZ | Expert | Two almost locked sets with a restricted common candidate |
| PermutationEnumeration | Expert | Enumerate valid permutations for a single clue |
| DualCluePermutation | Expert | Enumerate permutations using both opposing clues |
| SimpleForcingChain | Master | Assume a candidate of a cell that has two or three, propagate with basic techniques |
| FullForcingChain | Master | The same, but propagate with all techniques except the forcing chains |

#### Difficulty levels

- **Easy** — Naked/hidden singles only (init-time CluePruning is implicit from clue geometry and does not bump the rating)
- **Medium** — Requires visibility analysis
- **Hard** — Requires set-based, fish, or forward clue reasoning
- **Expert** — Requires ALS or clue permutation enumeration
- **Master** — Requires forcing-chain reasoning (assumption-based)

See [docs/logic-solver-analysis.md](https://github.com/sugyan/skyscrapers/blob/main/docs/logic-solver-analysis.md) for the full target-yield and technique-necessity analysis.

## unique_solution

`unique_solution(&puzzle)` returns a puzzle's solution when it has exactly one. It runs the logic solver first, without the last resort, and the backtracking solver only when the logic solver gets stuck. The backtracking search has no time limit, so a puzzle the logic solver gets stuck on can take seconds on 8×8.

## Benchmarks

`cargo +nightly bench -p skyscrapers-solver`

| Solver | n=4 | n=5 | n=6 | n=7 |
|---|---:|---:|---:|---:|
| BacktrackingSolver | 1.7 us | 29 us | 3.3 ms | 13.7 ms |
