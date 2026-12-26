import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    // The pages are files that load at once. Plain links fetch nothing before they are followed, where
    // Link would fetch every page of the footer for each visitor.
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  {
    // Installed as it is from affectUI. It keeps its newest props in a ref, and its covers are plain
    // images so that they can be any content.
    files: ["components/ui/cover-flow.tsx"],
    rules: { "react-hooks/refs": "off", "@next/next/no-img-element": "off" },
  },
]);

export default eslintConfig;
