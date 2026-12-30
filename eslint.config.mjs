import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { rules: { "@typescript-eslint/no-unused-vars": "error" } },
  {
    // The server's code holds the keys: nothing that ships to a phone may import it.
    files: ["src/components/**", "src/lib/**", "src/app/**/*.tsx"],
    rules: { "no-restricted-imports": ["error", { patterns: [{ group: ["@/server/*", "**/server/*"], message: "Server code stays on the server. Call its /api route instead." }] }] },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Somebody else's finished code (the face finder).
    "public/face/**",
  ]),
]);

export default eslintConfig;
