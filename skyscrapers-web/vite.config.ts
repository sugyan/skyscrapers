import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

// https://vite.dev/config/
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [react()],
  // Pre-bundling the wasm-pack output trips Vite's dependency analyzer.
  optimizeDeps: { exclude: ["skyscrapers-generator"] },
  // The dev server reads the WebAssembly from ../skyscrapers-generator/pkg.
  server: { fs: { allow: [".."] } },
});
