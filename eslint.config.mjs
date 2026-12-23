import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

/**
 * ESLint 9 flat config.
 *
 * Linting had been dead for a while, in two independent ways that both failed
 * quietly. `next lint` was removed in Next 16, so `npm run lint` passed the
 * word "lint" as a directory and reported "no such directory". And ESLint 9
 * reads flat config by default, so the repo's `.eslintrc.json` was not being
 * loaded even when eslint was invoked directly.
 *
 * `eslint-config-next` 16 ships a flat config of its own, which is imported
 * directly here. Wrapping the legacy config through FlatCompat instead throws
 * on a circular structure in the react plugin — the compatibility shim is the
 * wrong tool once the package has a native export.
 *
 * The ruleset is unchanged: this restores the linting the project already
 * intended rather than introducing a different opinion.
 *
 * `eslint-plugin-react-hooks` is held at 7.0.1 (package.json, `overrides`).
 * 7.1 reports 31 more places, 23 of them state set inside an effect, in code
 * that works. Clear those first, then drop the override.
 */
export default [
  {
    ignores: ["node_modules/**", ".next/**", ".next-build/**", ".design-screens/**", "public/**", "next-env.d.ts"],
  },
  ...(Array.isArray(nextCoreWebVitals) ? nextCoreWebVitals : [nextCoreWebVitals]),
  {
    // One icon family (docs/design/SYSTEM.md §6). react-icons was removed in the
    // phase 4 flip; this keeps it from coming back.
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["react-icons", "react-icons/*"], message: "Use lucide-react: one icon family (docs/design/SYSTEM.md §6)." }] },
      ],
    },
  },
];
