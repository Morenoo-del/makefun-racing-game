// Emberline GP — main.ts (Node 22, standard library only)
// The hand-in program: it copies this entry's game/ and screenshots/ into
// /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// It never deletes or recreates the output directory: the grader creates
// it, so this program only copies files into it and writes inside it.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: the text cap shapes the dossier's bytes; the rest
// refuse an entry the scorer would refuse (too many screenshots, one over
// 256 KiB, too many game files, game/ over 48 MiB, a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const dossierBytes = lstatSync(join(out, 'dossier.json')).size;
  console.log(`dossier.json written (${dossierBytes.toLocaleString('en-US')} bytes) to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

/** Every refusal buildDossier would make, one line each, for local runs. */
function refusalReport(dir: string, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const countEntries = (path: string): number => {
    let total = 0;
    const stack = [path];
    while (stack.length > 0) {
      const current = stack.pop()!;
      let entries;
      try {
        entries = readdirSync(current, { withFileTypes: true });
      } catch {
        found.push(`dossier: ${current} cannot be read`);
        continue;
      }
      for (const entry of entries) {
        total++;
        const child = join(current, entry.name);
        if (entry.isDirectory()) stack.push(child);
        else if (!entry.isFile()) found.push(`dossier: ${child} is a symbolic link or special file`);
      }
    }
    return total;
  };
  try {
    if (!lstatSync(gameDir).isDirectory()) found.push('dossier: game/ is missing or not a directory');
    else {
      const entries = countEntries(gameDir);
      if (entries > 993) found.push(`dossier cap: game/ has ${entries} files and directories (max 993)`);
      if (!existsSync(join(gameDir, 'index.html'))) found.push('dossier: game/index.html is missing');
    }
  } catch {
    found.push('dossier: game/ is missing or not a directory');
  }
  try {
    if (!lstatSync(shotsDir).isDirectory()) found.push('dossier: screenshots/ is missing or not a directory');
    else {
      const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
      if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
      if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
      for (const name of shots) {
        if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
          found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
        }
        if (lstatSync(join(shotsDir, name)).size > 262144) {
          found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
        }
      }
    }
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
