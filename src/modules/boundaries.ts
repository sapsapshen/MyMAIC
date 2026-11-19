import { promises as fs } from 'node:fs';
import path from 'node:path';

export const MODULES_ROOT = path.resolve(process.cwd(), 'src', 'modules');

export const MODULE_DEPENDENCIES = {
  kernel: [],
  identity: ['kernel', 'billing'],
  generation: ['kernel'],
  analytics: ['kernel'],
  billing: ['kernel', 'analytics'],
  companion: ['kernel'],
  assessment: ['kernel'],
  organization: ['kernel'],
} as const satisfies Record<string, readonly string[]>;

export type ModuleName = keyof typeof MODULE_DEPENDENCIES;

export interface ModuleImport {
  file: string;
  module: string;
  specifier: string;
  targetModule: string | null;
  deepImport: boolean;
}

export async function listModuleDirectories(): Promise<string[]> {
  const entries = await fs.readdir(MODULES_ROOT, { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

export async function listModuleFiles(moduleName: string): Promise<string[]> {
  const root = path.join(MODULES_ROOT, moduleName);
  const files: string[] = [];

  async function walk(directory: string) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
        files.push(fullPath);
      }
    }
  }

  await walk(root);
  return files.sort();
}

export function parseModuleImports(file: string, source: string): ModuleImport[] {
  const moduleName = path.relative(MODULES_ROOT, file).split(path.sep)[0];
  const specifiers = new Set<string>();
  const patterns = [
    /\bfrom\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];

  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      specifiers.add(match[1]);
    }
  }

  return [...specifiers]
    .filter((specifier) => specifier.startsWith('@/modules/'))
    .map((specifier) => {
      const [, , targetModule = '', ...rest] = specifier.split('/');
      return {
        file,
        module: moduleName,
        specifier,
        targetModule: targetModule || null,
        deepImport: rest.length > 0,
      };
    });
}

export function findBoundaryViolations(imports: ModuleImport[]): string[] {
  const violations: string[] = [];

  for (const entry of imports) {
    const relative = path.relative(process.cwd(), entry.file);
    if (!entry.targetModule) {
      violations.push(`${relative}: invalid module specifier ${entry.specifier}`);
      continue;
    }
    if (entry.module === entry.targetModule) continue;

    if (!(entry.targetModule in MODULE_DEPENDENCIES)) {
      violations.push(`${relative}: imports unregistered module "${entry.targetModule}"`);
      continue;
    }
    if (entry.deepImport) {
      violations.push(`${relative}: deep-imports "${entry.specifier}" instead of the module barrel`);
      continue;
    }
    const allowed = MODULE_DEPENDENCIES[entry.module as ModuleName] as readonly string[];
    if (!allowed.includes(entry.targetModule)) {
      violations.push(`${relative}: "${entry.module}" is not allowed to depend on "${entry.targetModule}"`);
    }
  }

  return violations;
}

export async function collectModuleImports(): Promise<ModuleImport[]> {
  const modules = await listModuleDirectories();
  const imports: ModuleImport[] = [];
  for (const moduleName of modules) {
    for (const file of await listModuleFiles(moduleName)) {
      const source = await fs.readFile(file, 'utf8');
      imports.push(...parseModuleImports(file, source));
    }
  }
  return imports;
}
