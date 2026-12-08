import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import vue from "eslint-plugin-vue";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "**/.next/**",
    "**/.venv/**",
    "**/coverage/**",
    "**/dist/**",
    "**/playwright-report/**",
    "**/test-results/**",
  ]),
  {
    files: ["**/*.{js,cjs,mjs,jsx}"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ["**/*.{ts,cts,mts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["templates/**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx,vue}"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["templates/**/*.vue"],
    extends: [vue.configs["flat/essential"]],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    files: ["packages/cli/src/{core,catalog}/**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.{1,2}/|(?:node:)?(?:path(?:/(?:posix|win32))?|url)$)",
              message: "CLI 核心只可静态导入本地模块和纯路径工具，I/O 通过接口交给适配器。",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        "EventSource",
        "WebSocket",
        "XMLHttpRequest",
        "fetch",
        "global",
        "globalThis",
        "module",
        "process",
        "require",
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression, TSImportEqualsDeclaration[moduleReference.type='TSExternalModuleReference']",
          message: "CLI 核心使用静态导入，依赖由 Lint 和目录依赖检查校验。",
        },
      ],
    },
  },
);
