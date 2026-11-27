import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import { globalIgnores } from 'eslint/config';

// HyperFrames is a self-contained, vendored upstream monorepo. It has its own
// lint command and is not imported by the Next.js application. Keeping it out
// of the app lint target makes `npm run lint` an actionable application gate.
const config = [
  globalIgnores([
    '.agents/**',
    '.gstack/**',
    '.local/**',
    'outputs/**',
    '.tmp/**',
    'tmp/**',
    'src/components/hyperframes/**',
    // islandcn is vendored upstream source refreshed from its registry; see
    // src/lib/island/VENDORED.md. Linting it here only produces findings we
    // cannot carry across a refresh.
    'src/lib/island/**',
    // Vendored Apache-2.0 skills from anthropics/skills; linted upstream, kept verbatim.
    'src/lib/server/pptx-skill/**',
  ]),
  ...nextVitals,
  ...nextTypescript,
  {
    // These React Compiler diagnostics flag legacy state-synchronization
    // patterns. They are valuable migration guidance, but must not turn a
    // behavior-preserving Next/React dependency update into a release blocker.
    // Keep the existing runtime semantics and migrate them incrementally.
    rules: {
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      // Manual useCallback deps are kept deliberately in sync with the app's
      // state-sync pattern; the compiler's inferred deps differ but the
      // existing runtime semantics are the source of truth.
      'react-hooks/preserve-manual-memoization': 'off',
    },
  },
  {
    files: ['**/*.cjs', 'download-server.js'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
];

export default config;
