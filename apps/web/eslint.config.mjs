import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  // public/stat.js: the Matomo tracker, checked in byte-identical to the release (ADR-004)
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "public/stat.js"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Package content must never be rendered as HTML (CLAUDE.md rule 6).
      "react/no-danger": "error",
    },
  },
];

export default config;
