/**
 * Shared in-memory registry of browser File / FileSystemFileHandle references
 * bridging MediaDatabaseManager folder scans and DjDualDeckStudio deck playback.
 * Zero-copy: stores lightweight references only (no eager blob URLs for 50k+ tracks).
 */

export type LocalMediaSource = File | FileSystemFileHandle;

const byIdRegistry = new Map<string, LocalMediaSource>();
const byPathRegistry = new Map<string, LocalMediaSource>();
const byNameRegistry = new Map<string, LocalMediaSource>();
const byStemRegistry = new Map<string, LocalMediaSource>();

function normalizePath(raw?: string): string {
  return (raw || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim().toLowerCase();
}

function extractBaseName(pathOrName: string): string {
  const norm = normalizePath(pathOrName);
  const idx = norm.lastIndexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

function stripLeadingFolder(pathStr: string): string {
  const norm = normalizePath(pathStr);
  const idx = norm.indexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

function normalizeStem(raw: string): string {
  return raw
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function registerLocalMediaSource(
  meta: { id?: string; name?: string; relativePath?: string },
  source: LocalMediaSource
): void {
  if (!source) return;
  if (meta.id) {
    byIdRegistry.set(meta.id, source);
  }
  const rel = normalizePath(meta.relativePath);
  if (rel) {
    byPathRegistry.set(rel, source);
    const stripped = stripLeadingFolder(rel);
    if (stripped && stripped !== rel) {
      byPathRegistry.set(stripped, source);
    }
    const base = extractBaseName(rel);
    if (base) {
      byNameRegistry.set(base, source);
      const stem = normalizeStem(base);
      if (stem) byStemRegistry.set(stem, source);
    }
  }
  const nameNorm = normalizePath(meta.name);
  if (nameNorm) {
    const base = extractBaseName(nameNorm);
    if (base) {
      byNameRegistry.set(base, source);
      const stem = normalizeStem(base);
      if (stem) byStemRegistry.set(stem, source);
    }
  }
}

export function findLocalMediaSource(query: {
  id?: string;
  filePath?: string;
  title?: string;
  artist?: string;
}): LocalMediaSource | undefined {
  if (query.id) {
    const direct = byIdRegistry.get(query.id);
    if (direct) return direct;
  }

  if (query.filePath) {
    const norm = normalizePath(query.filePath);
    if (norm) {
      const exactPath = byPathRegistry.get(norm);
      if (exactPath) return exactPath;

      const stripped = stripLeadingFolder(norm);
      if (stripped) {
        const strippedMatch = byPathRegistry.get(stripped);
        if (strippedMatch) return strippedMatch;
      }

      const base = extractBaseName(norm);
      if (base) {
        const baseMatch = byNameRegistry.get(base);
        if (baseMatch) return baseMatch;

        const stem = normalizeStem(base);
        if (stem) {
          const stemMatch = byStemRegistry.get(stem);
          if (stemMatch) return stemMatch;
        }
      }
    }
  }

  if (query.artist && query.title) {
    const combined = normalizeStem(`${query.artist} - ${query.title}`);
    if (combined) {
      const match = byStemRegistry.get(combined);
      if (match) return match;
    }
  }

  if (query.title) {
    const titleStem = normalizeStem(query.title);
    if (titleStem) {
      const match = byStemRegistry.get(titleStem);
      if (match) return match;
    }
  }

  return undefined;
}

export function getSharedLocalMediaCount(): number {
  return byNameRegistry.size;
}
