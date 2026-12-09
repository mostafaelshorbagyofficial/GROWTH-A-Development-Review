import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "scripts/**",
      "supabase/functions/**",
      "k3ab-dayr-flywt-presentation/**",
    ],
  },
];

export default eslintConfig;
