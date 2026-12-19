import js from "@eslint/js";
import nextVitals from "eslint-config-next/core-web-vitals";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/.vercel/**",
      "**/coverage/**",
      "**/next-env.d.ts",
      "frontend/public/vendor/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // Frontend: reglas de Next.js, React, hooks y accesibilidad (jsx-a11y)
  ...nextVitals.map((c) => ({ ...c, files: ["frontend/**/*.{ts,tsx,js,jsx,mjs}"] })),
  {
    files: ["frontend/**"],
    settings: { next: { rootDir: "frontend/" } },
  },
  {
    files: ["frontend/public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },
  prettier,
);
