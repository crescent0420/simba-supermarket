// ESLint 9 "flat" config with Next.js's recommended rules (React, hooks, accessibility basics,
// Core Web Vitals) and its TypeScript rules.
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: ['.next/**', 'node_modules/**', 'lib/api/schema.d.ts', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
];

export default config;
