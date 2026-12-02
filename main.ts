// Ember Circuit — make.fun entry program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from this repository into the output
// directory (MAKEFUN_OUTPUT_DIR, else /output) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts,
// exactly as the bounty requires. The copy is byte for byte, so the two
// runs the grader performs write identical output. Exits non-zero if the
// dossier refuses, so a bad entry fails loudly instead of handing in
// a partial /output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function copyTree(name) {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  if (!existsSync(from)) throw new Error(`Ember Circuit: missing ${name}/ in the repository`);
  cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Ember Circuit: wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
