import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MODULES_ROOT,
  MODULE_DEPENDENCIES,
  collectModuleImports,
  findBoundaryViolations,
  listModuleDirectories,
  parseModuleImports,
} from './boundaries.ts';

test('every module directory exposes a public barrel', async () => {
  for (const moduleName of await listModuleDirectories()) {
    const indexPath = path.join(MODULES_ROOT, moduleName, 'index.ts');
    const stat = await fs.stat(indexPath).catch(() => null);
    assert.ok(stat?.isFile(), `${moduleName} is missing index.ts`);
  }
});

test('module imports respect the dependency matrix and use barrels', async () => {
  const violations = findBoundaryViolations(await collectModuleImports());
  assert.deepEqual(violations, []);
});

test('kernel does not depend on any domain module', async () => {
  const imports = (await collectModuleImports()).filter((entry) => entry.module === 'kernel');
  assert.deepEqual(imports, []);
});

test('the dependency matrix only references known modules', () => {
  for (const [moduleName, dependencies] of Object.entries(MODULE_DEPENDENCIES)) {
    assert.ok(moduleName in MODULE_DEPENDENCIES, `${moduleName} is not registered`);
    for (const dependency of dependencies) {
      assert.ok(dependency in MODULE_DEPENDENCIES, `${moduleName} depends on unknown module ${dependency}`);
    }
  }
});

test('deep imports, unregistered modules, and forbidden edges are rejected', () => {
  const violations = findBoundaryViolations([
    {
      file: path.join(MODULES_ROOT, 'generation', 'example.ts'),
      module: 'generation',
      specifier: '@/modules/kernel/db',
      targetModule: 'kernel',
      deepImport: true,
    },
    {
      file: path.join(MODULES_ROOT, 'kernel', 'example.ts'),
      module: 'kernel',
      specifier: '@/modules/billing',
      targetModule: 'billing',
      deepImport: false,
    },
    {
      file: path.join(MODULES_ROOT, 'generation', 'example.ts'),
      module: 'generation',
      specifier: '@/modules/billing',
      targetModule: 'billing',
      deepImport: false,
    },
    {
      file: path.join(MODULES_ROOT, 'generation', 'example.ts'),
      module: 'generation',
      specifier: '@/modules/not-a-module',
      targetModule: 'not-a-module',
      deepImport: false,
    },
  ]);

  assert.equal(violations.length, 4);
  assert.ok(violations[0].includes('deep-imports'));
  assert.ok(violations[1].includes('kernel') && violations[1].includes('billing'));
  assert.ok(violations[2].includes('generation') && violations[2].includes('billing'));
  assert.ok(violations[3].includes('unregistered module'));
});

test('parser ignores relative and package imports', () => {
  const imports = parseModuleImports(
    path.join(MODULES_ROOT, 'kernel', 'example.ts'),
    [
      "import path from 'node:path';",
      "import { z } from 'zod';",
      "import { query } from './db';",
      "import { callDeepSeekChat } from '@/modules/kernel';",
      "const lazy = await import('@/modules/generation');",
    ].join('\n'),
  );

  assert.deepEqual(imports.map((entry) => entry.specifier), ['@/modules/kernel', '@/modules/generation']);
});
