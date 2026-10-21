export function readEnv(name: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

export function requireEnv(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const value = readEnv(name, env);
  if (!value) {
    throw new Error(`${name} is required but not configured.`);
  }
  return value;
}

export function readNumberEnv(name: string, fallback: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = readEnv(name, env);
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function readBooleanEnv(name: string, fallback = false, env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = readEnv(name, env)?.toLowerCase();
  if (!raw) return fallback;
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}
