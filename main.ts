// A two-phase (Kociemba) Rubik's Cube solver: for every instance in the
// input directory it reads cube.txt — a 54-letter facelet string in
// Kociemba order (faces U, R, F, D, L, B) — and writes solution.txt, a
// space-separated move sequence in the half-turn metric that solves it.
//
// Solving strategy (src/solve.ts): phase 1 searches with IDA* over the
// corner-twist, edge-flip and UD-slice coordinates for a sequence that
// brings the cube into the subgroup G1 = <U, D, R2, F2, L2, B2>; phase 2
// then solves the remaining permutations with the ten G1 moves only.
// Phase-1 depth grows from its pruning-table lower bound, every phase-1
// solution is completed by phase 2, and the shortest complete solution
// wins. The whole search runs twice per cube — once on the cube and
// once on its inverse, whose two-phase decomposition often runs
// shorter — under a fixed node budget (never a clock reading), so the
// answers are byte-identical from run to run.
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMoves, fromFacelets } from './src/cubie.ts';
import { initSolver, solveCube } from './src/solve.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Deterministic work budget per cube and search direction, in DFS
 *  nodes: large enough to polish most cubes below 20 moves, small
 *  enough that ten cubes finish far inside the set's wall budget. */
const NODE_BUDGET_PER_DIRECTION = 12_000_000;

initSolver();
for (const id of readdirSync(I).sort()) {
  const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(text);
  const answer = cube === null ? '' : formatMoves(solveCube(cube, NODE_BUDGET_PER_DIRECTION));
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), answer === '' ? '\n' : answer + '\n');
}
