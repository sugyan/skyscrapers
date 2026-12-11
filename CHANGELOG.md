# Changelog

## [v0.1.5](https://github.com/sugyan/skyscrapers/compare/skyscrapers-tauri/v0.1.4...skyscrapers-tauri/v0.1.5) - 2026-12-11
- Add `onComplete` to `<Player>`, and complete only a board that matches the solution by @sugyan in https://github.com/sugyan/skyscrapers/pull/80
- Ignore keys meant for form fields and dialogs in `<Player>`'s shortcuts by @sugyan in https://github.com/sugyan/skyscrapers/pull/81
- Drop a hint that arrives after the board changed by @sugyan in https://github.com/sugyan/skyscrapers/pull/82
- Add `solve_puzzle` to the generator WebAssembly by @sugyan in https://github.com/sugyan/skyscrapers/pull/84

## [v0.1.4](https://github.com/sugyan/skyscrapers/compare/skyscrapers-tauri/v0.1.3...skyscrapers-tauri/v0.1.4) - 2026-07-28
- Name both ALS groups in the ALS-XZ hint text by @sugyan in https://github.com/sugyan/skyscrapers/pull/67
- Auto-detect and display difficulty for "Any" generation by @sugyan in https://github.com/sugyan/skyscrapers/pull/69
- Add dedicated highlight selector to decouple highlighting from value entry by @sugyan in https://github.com/sugyan/skyscrapers/pull/70
- Expand the highlight picker inline instead of overlaying controls by @sugyan in https://github.com/sugyan/skyscrapers/pull/71
- Show generation seed on web puzzle page by @sugyan in https://github.com/sugyan/skyscrapers/pull/72
- Add difficulty-texture analysis to skyscrapers-analysis by @sugyan in https://github.com/sugyan/skyscrapers/pull/73
- Add bottleneck-count difficulty analysis (Stage 2, exploratory) by @sugyan in https://github.com/sugyan/skyscrapers/pull/74
- Add PrefixPermutation (Hard) forward-visibility logic technique by @sugyan in https://github.com/sugyan/skyscrapers/pull/75
- Fix `cargo clippy --all-targets` on stable and enforce clippy/fmt in CI by @sugyan in https://github.com/sugyan/skyscrapers/pull/76
- Share the app shell between web and Tauri via `<PuzzleApp>` by @sugyan in https://github.com/sugyan/skyscrapers/pull/77
- Add lint, format and typecheck to the Tauri frontend by @sugyan in https://github.com/sugyan/skyscrapers/pull/78

## [v0.1.3](https://github.com/sugyan/skyscrapers/compare/skyscrapers-tauri/v0.1.2...skyscrapers-tauri/v0.1.3) - 2026-06-05
- Fix player-dist workflow after transport-neutral player refactor by @sugyan in https://github.com/sugyan/skyscrapers/pull/63
- Cap XY-Chain at the XY-Wing and rank difficulty by tier by @sugyan in https://github.com/sugyan/skyscrapers/pull/64
- Adopt modern foo.rs module layout in skyscrapers-solver by @sugyan in https://github.com/sugyan/skyscrapers/pull/66

## [v0.1.2](https://github.com/sugyan/skyscrapers/compare/skyscrapers-tauri/v0.1.1...skyscrapers-tauri/v0.1.2) - 2026-06-01
- Rename app to Skyscrapers, add themed icon, build macOS arm64-only by @sugyan in https://github.com/sugyan/skyscrapers/pull/61

## [v0.1.1](https://github.com/sugyan/skyscrapers/compare/skyscrapers-tauri/v0.1.0...skyscrapers-tauri/v0.1.1) - 2026-05-30
- Build macOS bundle unsigned when APPLE_* secrets are absent by @sugyan in https://github.com/sugyan/skyscrapers/pull/59

## [v0.1.0](https://github.com/sugyan/skyscrapers/commits/skyscrapers-tauri/v0.1.0) - 2026-05-29
- Add minimal API definition for latin-sampler v0.1 by @sugyan in https://github.com/sugyan/skyscrapers/pull/1
- Implement MCMC moves and sample function for latin-sampler v0.1 by @sugyan in https://github.com/sugyan/skyscrapers/pull/2
- Implement Jacobson-Matthews algorithm for ergodic Latin square sampling by @sugyan in https://github.com/sugyan/skyscrapers/pull/3
- Performance improvements and uniformity verification tools by @sugyan in https://github.com/sugyan/skyscrapers/pull/4
- Add fixed-interval sampling for improved uniformity by @sugyan in https://github.com/sugyan/skyscrapers/pull/5
- Optimize sampling performance with stack allocations and auto-scaling burn_in by @sugyan in https://github.com/sugyan/skyscrapers/pull/6
- Improve uniformity test and remove unnecessary sampling_interval by @sugyan in https://github.com/sugyan/skyscrapers/pull/7
- Add Sampler iterator with thinning for independent samples by @sugyan in https://github.com/sugyan/skyscrapers/pull/9
- Add skyscrapers-core and skyscrapers-generator (stage A) by @sugyan in https://github.com/sugyan/skyscrapers/pull/10
- Add skyscrapers-solver with BacktrackingSolver by @sugyan in https://github.com/sugyan/skyscrapers/pull/11
- Add skyscrapers-generator Stage B greedy removal by @sugyan in https://github.com/sugyan/skyscrapers/pull/12
- Add skyscrapers-cli with generate and solve subcommands by @sugyan in https://github.com/sugyan/skyscrapers/pull/13
- Add skyscrapers-web: puzzle player + GitHub Pages deploy by @sugyan in https://github.com/sugyan/skyscrapers/pull/14
- Migrate skyscrapers-web to Tailwind CSS v4 by @sugyan in https://github.com/sugyan/skyscrapers/pull/15
- Add lint, format, test CI for skyscrapers-web by @sugyan in https://github.com/sugyan/skyscrapers/pull/16
- Improve skyscrapers-web: clue arrows, check button, sample redesign by @sugyan in https://github.com/sugyan/skyscrapers/pull/17
- Add candidates (pencil marks) and fix 4x4 sample puzzle by @sugyan in https://github.com/sugyan/skyscrapers/pull/18
- Add SAT-based solver using varisat by @sugyan in https://github.com/sugyan/skyscrapers/pull/19
- Improve BacktrackingSolver performance with early clue checking by @sugyan in https://github.com/sugyan/skyscrapers/pull/20
- Remove SAT-based solver by @sugyan in https://github.com/sugyan/skyscrapers/pull/21
- Add WASM support to skyscrapers-generator by @sugyan in https://github.com/sugyan/skyscrapers/pull/22
- Refactor core types to 2D storage, add serde feature, return solution from generate by @sugyan in https://github.com/sugyan/skyscrapers/pull/23
- Integrate WASM puzzle generator into web app by @sugyan in https://github.com/sugyan/skyscrapers/pull/24
- Add How to Play modal for puzzle rules by @sugyan in https://github.com/sugyan/skyscrapers/pull/25
- Improve web UI usability and visual feedback by @sugyan in https://github.com/sugyan/skyscrapers/pull/26
- Add logic solver with human-technique difficulty rating by @sugyan in https://github.com/sugyan/skyscrapers/pull/27
- Add ALS-XZ logic technique for finer difficulty granularity by @sugyan in https://github.com/sugyan/skyscrapers/pull/28
- Decompose logic solver step trace and add solve --logic CLI by @sugyan in https://github.com/sugyan/skyscrapers/pull/29
- Refactor logic solver for clarity and reuse by @sugyan in https://github.com/sugyan/skyscrapers/pull/30
- Add difficulty-controlled puzzle generation by @sugyan in https://github.com/sugyan/skyscrapers/pull/31
- Expose difficulty-controlled generation in web UI by @sugyan in https://github.com/sugyan/skyscrapers/pull/32
- Add narrow VisibilityAnalysis technique and surface init pruning by @sugyan in https://github.com/sugyan/skyscrapers/pull/34
- Remove W-Wing logic technique by @sugyan in https://github.com/sugyan/skyscrapers/pull/35
- Add skyscrapers-analysis crate and commit logic-solver analysis doc by @sugyan in https://github.com/sugyan/skyscrapers/pull/36
- Add Hint button backed by the logic solver by @sugyan in https://github.com/sugyan/skyscrapers/pull/37
- Web UI: pencil-mark-driven hint workflow, Undo, and control reorganization by @sugyan in https://github.com/sugyan/skyscrapers/pull/38
- Web UI: small mobile follow-ups (tap-to-deselect, NumberPad pointerdown) by @sugyan in https://github.com/sugyan/skyscrapers/pull/39
- Simplify difficulty rating: drop redundant techniques, merge to 5 levels by @sugyan in https://github.com/sugyan/skyscrapers/pull/40
- Add XY-Chain technique; move ALS-XZ to Expert by @sugyan in https://github.com/sugyan/skyscrapers/pull/41
- Split PermutationEnumeration: trivial cases drop to Hard by @sugyan in https://github.com/sugyan/skyscrapers/pull/42
- core: validate value ranges in Board::set and Clues setters by @sugyan in https://github.com/sugyan/skyscrapers/pull/43
- Web UI: hint clarity, button layout, reset safety, single-candidate shortcut by @sugyan in https://github.com/sugyan/skyscrapers/pull/44
- Web UI: extend double-tap confirm to effective single candidate by @sugyan in https://github.com/sugyan/skyscrapers/pull/45
- Dispatch SimplePermutation before AlsXz at Hard tier by @sugyan in https://github.com/sugyan/skyscrapers/pull/46
- docs: regenerate logic-solver-analysis against current solver by @sugyan in https://github.com/sugyan/skyscrapers/pull/47
- Extract player UI into skyscrapers-player package by @sugyan in https://github.com/sugyan/skyscrapers/pull/48
- Web UI: dedupe react to fix duplicate-instance hook crash by @sugyan in https://github.com/sugyan/skyscrapers/pull/50
- Auto-build player-dist branch on main push by @sugyan in https://github.com/sugyan/skyscrapers/pull/49
- docs: rewrite root README and add per-crate READMEs by @sugyan in https://github.com/sugyan/skyscrapers/pull/51
- Web UI: shrink NumberPad buttons for n=7,8 to avoid mobile wrap by @sugyan in https://github.com/sugyan/skyscrapers/pull/52
- Add skyscrapers-tauri: native desktop/mobile app via Tauri v2 by @sugyan in https://github.com/sugyan/skyscrapers/pull/53
- Web UI: auto-fill memo when Hint is pressed on an empty grid by @sugyan in https://github.com/sugyan/skyscrapers/pull/54
- Web UI: replace default Vite favicon and page title by @sugyan in https://github.com/sugyan/skyscrapers/pull/55
- Make skyscrapers-player transport-neutral; move WasmEngine to web by @sugyan in https://github.com/sugyan/skyscrapers/pull/56
- Add Tauri CI: PR smoke build + tagpr-driven release pipeline by @sugyan in https://github.com/sugyan/skyscrapers/pull/57
