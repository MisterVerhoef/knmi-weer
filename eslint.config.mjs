import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

import noDataCacheBytes from "./eslint-rules/no-data-cache-bytes.cjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    files: ["**/*.{ts,tsx,js,mjs,cjs}"],
    plugins: {
      knmi: {
        rules: {
          "no-data-cache-bytes": noDataCacheBytes,
        },
      },
    },
    rules: {
      "knmi/no-data-cache-bytes": "error",
    },
  },
];

export default eslintConfig;