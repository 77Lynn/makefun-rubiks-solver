// solve.ts — Kociemba's two-phase search, written from the published
// algorithm. Phase 1 searches (with IDA* over the twist/flip/slice
// coordinates) for a move sequence that brings the cube into the subgroup
// G1 = <U, D, R2, F2, L2, B2>, where all orientations are solved and the
// UD-slice edges sit in the slice. Phase 2 then solves the permutation
// coordinates using only the ten G1 moves. Phase-1 depth grows from its
// lower bound; every phase-1 solution is completed by a phase-2 IDA*, and
// the best complete solution seen is kept. Adjacent moves on the same face
// are merged where phase 1 meets phase 2.
//
// Everything is budgeted by a deterministic node counter — never by the
// clock — so two runs of the program produce byte-identical output.

import { MOVES, invertCubie, isSolved, multiply } from './cubie.ts';
import type { Cubie } from './cubie.ts';
import {
  G1_MOVES,
  buildMoveTables,
  getCornerPerm,
  getEdgePerm,
  getFlip,
  getSlice,
  getSlicePerm,
  getTwist,
} from './coords.ts';
import type { MoveTables } from './coords.ts';
import { buildPruneTables } from './tables.ts';
import type { PruneTables } from './tables.ts';

let MT: MoveTables | null = null;
let PT: PruneTables | null = null;

/** Builds the move and pruning tables once (a few seconds), then reuses them. */
export function initSolver(): void {
  if (MT !== null) return;
  MT = buildMoveTables();
  PT = buildPruneTables(MT);
}

/** Work budget per search direction, in DFS nodes visited. */
export const DIRECTION_NODE_BUDGET = 12_000_000;
/** Stop improving once a solution this short is in hand. */
const TARGET_LENGTH = 17;
/** The first complete solution is accepted up to this length. */
const FIRST_SOLUTION_CAP = 25;

const faceOf = (m: number): number => (m / 3) | 0;

/**
 * Canonical move-order pruning: never turn the same face twice in a row,
 * and on one axis (U/D, R/L, F/B) only allow the higher face after the
 * lower one. Same-axis moves commute, so every reachable state keeps a
 * canonical sequence of the same length; the pruning only removes
 * duplicate routes to it.
 */
function allowed(m: number, last: number): boolean {
  if (last < 0) return true;
  const fm = faceOf(m);
  const fl = faceOf(last);
  if (fm === fl) return false;
  if (fm % 3 === fl % 3 && fm < fl) return false;
  return true;
}

/** Concatenates two move lists, merging same-face neighbours at the seam
 *  (and inside, defensively) in quarter-turn arithmetic. */
export function mergeMoves(a: number[], b: number[]): number[] {
  const stack: { face: number; q: number }[] = [];
  for (const list of [a, b]) {
    for (const m of list) {
      const face = faceOf(m);
      const q = (m % 3) + 1; // quarter turns: 1, 2 or 3
      const top = stack[stack.length - 1];
      if (top && top.face === face) {
        const sum = (top.q + q) % 4;
        if (sum === 0) stack.pop();
        else top.q = sum;
      } else {
        stack.push({ face, q });
      }
    }
  }
  return stack.map(({ face, q }) => face * 3 + (q - 1));
}

interface Search {
  nodes: number;
  budget: number;
  stop: boolean;
  best: number[];
  bestLen: number;
}

function overBudget(s: Search): boolean {
  return s.nodes > s.budget;
}

/** Phase-2 IDA*: exact-depth DFS over the permutation coordinates.
 *  Returns true (with `out` filled) when a solution of exactly `depth`
 *  moves exists. */
function phase2DFS(
  s: Search,
  cp: number,
  ep: number,
  sp: number,
  depth: number,
  last: number,
  out: number[],
): boolean {
  const mt = MT as MoveTables;
  const pt = PT as PruneTables;
  const h = Math.max(pt.cornerSlice[cp * 24 + sp], pt.edgeSlice[ep * 24 + sp]);
  if (h > depth) return false;
  if (depth === 0) return h === 0;
  for (const m of G1_MOVES) {
    if (!allowed(m, last)) continue;
    if ((++s.nodes & 1023) === 0 && overBudget(s)) {
      s.stop = true;
      return false;
    }
    out.push(m);
    if (phase2DFS(s, mt.cornerPerm[cp * 18 + m], mt.edgePerm[ep * 18 + m], mt.slicePerm[sp * 18 + m], depth - 1, m, out)) {
      return true;
    }
    out.pop();
    if (s.stop) return false;
  }
  return false;
}

/** A phase-1 endpoint was reached: complete it with phase 2 and keep the
 *  completion if the merged total beats the best solution so far. */
function completeWithPhase2(s: Search, cube: Cubie, s1: number[]): void {
  const pt = PT as PruneTables;
  let st = cube;
  for (const m of s1) st = multiply(st, MOVES[m]);
  const cp = getCornerPerm(st.cp);
  const ep = getEdgePerm(st.ep);
  const sp = getSlicePerm(st.ep);
  const h2 = Math.max(pt.cornerSlice[cp * 24 + sp], pt.edgeSlice[ep * 24 + sp]);
  const d1 = s1.length;
  // Even with a one-move merge at the seam, this endpoint cannot win.
  if (d1 + h2 - 1 >= s.bestLen) return;
  const limit = s.bestLen - d1;
  const s2: number[] = [];
  for (let d2 = h2; d2 <= limit; d2++) {
    if (phase2DFS(s, cp, ep, sp, d2, -1, s2)) {
      const merged = mergeMoves(s1, s2);
      if (merged.length < s.bestLen) {
        s.bestLen = merged.length;
        s.best = merged;
      }
      return; // d2 grows from the lower bound, so this was its shortest completion
    }
    if (s.stop) return;
  }
}

/** Phase-1 IDA*: exact-depth DFS over twist/flip/slice. At depth 0 the
 *  pruning values are 0 exactly when the cube is in G1. */
function phase1DFS(
  s: Search,
  cube: Cubie,
  moves: number[],
  twist: number,
  flip: number,
  slice: number,
  depth: number,
  last: number,
): void {
  const mt = MT as MoveTables;
  const pt = PT as PruneTables;
  const h = Math.max(pt.twistSlice[twist * 495 + slice], pt.flipSlice[flip * 495 + slice]);
  if (h > depth) return;
  if (depth === 0) {
    completeWithPhase2(s, cube, moves);
    return;
  }
  for (let m = 0; m < 18; m++) {
    if (!allowed(m, last)) continue;
    if ((++s.nodes & 1023) === 0 && overBudget(s)) {
      s.stop = true;
      return;
    }
    moves.push(m);
    phase1DFS(s, cube, moves, mt.twist[twist * 18 + m], mt.flip[flip * 18 + m], mt.slice[slice * 18 + m], depth - 1, m);
    moves.pop();
    if (s.stop || s.bestLen <= TARGET_LENGTH) return;
  }
}

/** The inverse of a move sequence: reverse it and invert every move. If
 *  the sequence solves the inverse cube, this one solves the cube. */
export function invertMoves(moves: number[]): number[] {
  const out: number[] = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    out.push(faceOf(m) * 3 + (2 - (m % 3)));
  }
  return out;
}

/** One improving two-phase search in a single direction (the cube as
 *  given), bounded by the direction's node budget. Returns the best
 *  solution found, or [] when none was found inside the budget. */
function searchDirection(cube: Cubie, budget: number): { moves: number[]; nodes: number } {
  const pt = PT as PruneTables;
  const twist = getTwist(cube.co);
  const flip = getFlip(cube.eo);
  const slice = getSlice(cube.ep);
  const lb = Math.max(pt.twistSlice[twist * 495 + slice], pt.flipSlice[flip * 495 + slice]);
  const s: Search = { nodes: 0, budget, stop: false, best: [], bestLen: FIRST_SOLUTION_CAP };
  const moves: number[] = [];
  for (let d1 = lb; d1 <= 13 && !s.stop; d1++) {
    if (d1 >= s.bestLen) break;
    phase1DFS(s, cube, moves, twist, flip, slice, d1, -1);
    if (s.bestLen <= TARGET_LENGTH) break;
  }
  if (s.bestLen >= FIRST_SOLUTION_CAP) {
    // Fallback: no solution inside the improving search's budget — rerun
    // as a plain first-solution search with the cap lifted and a fresh
    // budget. A two-phase search at these depths solves any cube.
    const s2: Search = { nodes: 0, budget, stop: false, best: [], bestLen: 30 };
    for (let d1 = lb; d1 <= 14 && !s2.stop; d1++) {
      phase1DFS(s2, cube, moves, twist, flip, slice, d1, -1);
      if (s2.bestLen < 30) break;
    }
    return { moves: s2.best, nodes: s.nodes + s2.nodes };
  }
  return { moves: s.best, nodes: s.nodes };
}

/** Diagnostics for local tuning only: nodes spent by the latest solveCube. */
export const searchStats = { nodes: 0 };

/**
 * Solves one cubie cube, returning move numbers (face * 3 + power).
 * Runs the improving search on the cube and — because a two-phase
 * decomposition of the inverse cube often runs shorter — on its inverse
 * as well, keeping whichever solution is shorter. An already-solved
 * cube returns the empty list.
 */
export function solveCube(cube: Cubie, budgetPerDirection: number = DIRECTION_NODE_BUDGET): number[] {
  initSolver();
  if (isSolved(cube)) return [];
  const fwd = searchDirection(cube, budgetPerDirection);
  let best = fwd.moves;
  let nodes = fwd.nodes;
  if (best.length === 0 || best.length > TARGET_LENGTH) {
    const inv = searchDirection(invertCubie(cube), budgetPerDirection);
    nodes += inv.nodes;
    if (inv.moves.length > 0) {
      const cand = invertMoves(inv.moves);
      if (best.length === 0 || cand.length < best.length) best = cand;
    }
  }
  searchStats.nodes = nodes;
  return best;
}
