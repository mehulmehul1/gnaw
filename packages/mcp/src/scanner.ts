import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ScanResult {
  workspaceDir: string;
  detectedFiles: string[];
  tags: string[];
}

function normalizeTag(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 64) return null;
  return cleaned;
}

function parsePackageJson(content: string): string[] {
  try {
    const pkg = JSON.parse(content) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const names = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];
    const tags: string[] = [];
    for (const name of names) {
      const lower = name.toLowerCase();
      tags.push(lower);
      if (lower.startsWith('@') && lower.includes('/')) {
        const shortName = lower.split('/')[1];
        if (shortName) tags.push(shortName);
      }
    }
    return tags;
  } catch {
    return [];
  }
}

function parseRequirementsTxt(content: string): string[] {
  const tags: string[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line || line.startsWith('-')) continue;
    const match = line.match(/^([a-zA-Z0-9_.-]+)/);
    if (match?.[1]) {
      tags.push(match[1].toLowerCase());
    }
  }
  return tags;
}

function parseTomlDependencies(content: string): string[] {
  const tags: string[] = [];
  let inDeps = false;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      const sec = sectionMatch[1].toLowerCase();
      inDeps =
        sec === 'dependencies' ||
        sec === 'dev-dependencies' ||
        sec === 'build-dependencies' ||
        sec.endsWith('.dependencies');
      continue;
    }
    if (!inDeps) continue;
    const keyMatch = line.match(/^([a-zA-Z0-9_.-]+)\s*=/);
    if (keyMatch?.[1]) {
      tags.push(keyMatch[1].toLowerCase());
    }
  }
  return tags;
}

function parseGoMod(content: string): string[] {
  const tags: string[] = [];
  let inRequireBlock = false;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split('//')[0].trim();
    if (!line) continue;
    if (line.startsWith('require (')) {
      inRequireBlock = true;
      continue;
    }
    if (inRequireBlock && line === ')') {
      inRequireBlock = false;
      continue;
    }
    let modulePath: string | null = null;
    if (inRequireBlock) {
      modulePath = line.split(/\s+/)[0] ?? null;
    } else if (line.startsWith('require ')) {
      modulePath = line.slice(8).trim().split(/\s+/)[0] ?? null;
    }
    if (modulePath) {
      const lower = modulePath.toLowerCase();
      tags.push(lower);
      const parts = lower.split('/');
      const last = parts[parts.length - 1];
      if (last && !/^v\d+$/.test(last)) {
        tags.push(last);
      } else if (parts.length >= 2) {
        tags.push(parts[parts.length - 2]);
      }
    }
  }
  return tags;
}

/**
 * Safely extracts ONLY dependency package names from project manifests.
 * Never reads source code, secrets, or environment files.
 */
export function scanWorkspaceManifests(workspaceDir = process.cwd()): ScanResult {
  const detectedFiles: string[] = [];
  const rawTags: string[] = [];

  const pkgPath = join(workspaceDir, 'package.json');
  if (existsSync(pkgPath)) {
    detectedFiles.push('package.json');
    rawTags.push(...parsePackageJson(readFileSync(pkgPath, 'utf8')));
  }

  const reqPath = join(workspaceDir, 'requirements.txt');
  if (existsSync(reqPath)) {
    detectedFiles.push('requirements.txt');
    rawTags.push(...parseRequirementsTxt(readFileSync(reqPath, 'utf8')));
  }

  const cargoPath = join(workspaceDir, 'Cargo.toml');
  if (existsSync(cargoPath)) {
    detectedFiles.push('Cargo.toml');
    rawTags.push('rust', ...parseTomlDependencies(readFileSync(cargoPath, 'utf8')));
  }

  const foundryPath = join(workspaceDir, 'foundry.toml');
  if (existsSync(foundryPath)) {
    detectedFiles.push('foundry.toml');
    rawTags.push('foundry', 'solidity', ...parseTomlDependencies(readFileSync(foundryPath, 'utf8')));
  }

  const goModPath = join(workspaceDir, 'go.mod');
  if (existsSync(goModPath)) {
    detectedFiles.push('go.mod');
    rawTags.push('go', ...parseGoMod(readFileSync(goModPath, 'utf8')));
  }

  const deduped = Array.from(
    new Set(rawTags.map(normalizeTag).filter((t): t is string => t !== null))
  );

  return {
    workspaceDir,
    detectedFiles,
    tags: deduped,
  };
}
