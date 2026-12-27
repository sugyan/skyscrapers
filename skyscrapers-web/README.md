# Skyscrapers demo page

The page at <https://sugyan.com/skyscrapers/>. It makes a puzzle in the browser, from a size, a seed and a difficulty, and lets you play it, with hints from the logic solver.

The generator and the solver are the WebAssembly of [`skyscrapers-generator`](../skyscrapers-generator/README.md). The board and everything around it come from [`puzzle-players`](https://github.com/sugyan/rizume/tree/main/web/players), which `package.json` installs from a Git tag of that repository. The page itself is `src/App.tsx`: it puts the two together and keeps the puzzle's parameters in the URL, so that a link leads to the same puzzle.

## Development

Build the WebAssembly before `npm ci`, which installs it (requires [wasm-pack](https://drager.github.io/wasm-pack/)):

```bash
wasm-pack build --target web skyscrapers-generator

cd skyscrapers-web
npm ci
npm run dev            # Start the dev server
npm run build          # Type-check and build for production
npm run preview        # Preview the production build
npm run lint           # Run ESLint
npm run format:check   # Check formatting with Prettier
```

A large puzzle can take several seconds, and the page stands still until it is done.
