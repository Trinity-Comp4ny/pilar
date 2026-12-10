import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Regras de compiler do react-hooks v7 (chegaram no bump para eslint@10 de
      // 2026-07-25, que zerou 5 advisories high da cadeia minimatch/brace-expansion).
      // O codebase antecede elas: 71 ocorrências medidas na adoção, nenhuma é bug
      // conhecido. Ficam visíveis como warning para corrigir aos poucos, em vez de
      // travar todo merge. Condição de saída: quando a contagem chegar a zero num
      // módulo, subir para "error" com um override por pasta.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      // "error" com as ocorrências antigas congeladas em eslint-suppressions.json
      // (ver o bloco do design system abaixo): console.log novo reprova o CI.
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    // ADR 0008 (design system): páginas não definem cor de componente na mão.
    // "error" desde 07/10, com as 68 ocorrências legadas congeladas em
    // eslint-suppressions.json (bulk suppressions nativo do ESLint). Como warning
    // a regra só pedia por favor; agora ocorrência NOVA reprova o CI e a dívida
    // antiga só encolhe. Corrigiu uma legada? Rode `npm run lint:prune` para tirar
    // a supressão (o ESLint reprova supressão que sobrou, então a catraca aperta).
    files: ["src/pages/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    // landing/ é superfície de marketing, fora do design system do app (ADR 0008 item 6).
    ignores: ["src/components/ui/**", "src/pages/landing/**", "src/pages/Landing.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          // padrão da deriva: fundo sólido bg-brand + hover na MESMA string
          // (hover isolado em chip/nav é tint legítimo e passa)
          selector: 'Literal[value=/(?=.*\\bbg-brand\\s)(?=.*hover:bg-brand\\u002F\\d)/]',
          message: "Use <Button variant=\"brand\"> em vez de re-estilizar com bg-brand/hover (ADR 0008).",
        },
        {
          selector: 'JSXAttribute[name.name="variant"] Literal[value="orange"]',
          message: 'variant="orange" foi renomeada: use variant="brand" (ADR 0008).',
        },
        {
          selector: "Literal[value=/\\b(?:bg|text|border)-(?:emerald|red|green|amber|yellow|blue|slate|gray|zinc)-\\d{2,3}\\b/]",
          message: "Cor primitiva Tailwind em página: use token semântico de src/styles/tokens.css (ADR 0008).",
        },
        {
          selector: 'NewExpression[callee.object.name="Intl"][callee.property.name="NumberFormat"]',
          message: "Formatação centralizada: importe de @/lib/format (ADR 0008).",
        },
      ],
    },
  },
  {
    // Q6 — piso tipográfico (brand/typography.md §4): 12px (text-xs) é o piso.
    // "error": qualquer ocorrência NOVA de tamanho abaixo do piso reprova o CI.
    // As exceções legítimas de 11px (rótulo em caixa-alta >=500 com tracking
    // >=+0,04em, listadas em docs/design/exceptions-11px.md) ficam congeladas em
    // eslint-suppressions.json, no mesmo mecanismo do bloco ADR 0008 acima.
    // Vale para o app e o marketing (apps/marketing/**): o piso é da marca.
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'Literal[value=/\\btext-3xs\\b/]',
          message: "Piso tipográfico (typography.md §4): text-3xs é 10px. Use text-xs (12px) no mínimo.",
        },
        {
          selector: 'Literal[value=/\\btext-2xs\\b/]',
          message: "Piso tipográfico (typography.md §4): text-2xs é 11px. Use text-xs (12px) no mínimo — 11px só para rótulo em caixa-alta >=500 com tracking >=+0,04em.",
        },
        {
          selector: 'Literal[value=/text-\\[10px\\]/]',
          message: "Piso tipográfico (typography.md §4): nada de 10px. Use text-xs (12px) no mínimo.",
        },
        {
          selector: 'Literal[value=/text-\\[10\\.5px\\]/]',
          message: "Piso tipográfico (typography.md §4): nada de 10,5px. Use text-xs (12px) no mínimo.",
        },
        {
          selector: 'Literal[value=/text-\\[11px\\]/]',
          message: "Piso tipográfico (typography.md §4): 11px só para rótulo em caixa-alta >=500 com tracking >=+0,04em (ver docs/design/exceptions-11px.md). Fora disso, use text-xs (12px).",
        },
      ],
    },
  },
);
