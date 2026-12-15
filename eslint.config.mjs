import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Benchmark payload fixtures/oracle/controls are CommonJS executed inside
  // temp workspaces with plain `node --test` (no repo tsconfig/types) — linting
  // them as TS-strict repo code is a category error.
  { ignores: ["dist/", "node_modules/", "coverage/", "benchmarks/examples/**/*.js"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["scripts/**/*.mjs", "eslint.config.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
      },
    },
  },
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
);
