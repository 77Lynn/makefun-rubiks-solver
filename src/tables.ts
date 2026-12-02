// tables.ts — pruning tables for the two-phase search, generated at startup
// by breadth-first search from the goal state over pairs of coordinates:
//
//   phase 1: (twist, slice) and (flip, slice)   — 2187×495 and 2048×495
//   phase 2: (cornerPerm, slicePerm) and (edgePerm, slicePerm)
//                                               — 40320×24 each, G1 moves only
//
// A table entry is the exact distance, in the moves the phase allows, from
// that coordinate pair to the pair's goal; the search's heuristic is the max
// of the two tables of its phase, which is admissible. Distances fit in a
// byte; 255 marks "not reached yet" during generation and never survives it
// (both coordinate graphs are connected under their move sets).

import { ALL_MOVES, G1_MOVES, SLICE_SOLVED } from './coords.ts';
import type { MoveTables } from './coords.ts';

export interface PruneTables {
  twistSlice: Uint8Array;
  flipSlice: Uint8Array;
  cornerSlice: Uint8Array;
  edgeSlice: Uint8Array;
}

/**
 * BFS distances to the goal state (goalA, goalB) over the product coordinate
 * (a, b), where a moves by tableA and b by tableB, both 18-stride tables.
 * The state index is a * sizeB + b.
 */
function buildPrune(
  sizeA: number,
  sizeB: number,
  tableA: Uint16Array,
  tableB: Uint16Array,
  moves: number[],
  goalA: number,
  goalB: number,
): Uint8Array {
  const size = sizeA * sizeB;
  const dist = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  const start = goalA * sizeB + goalB;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / sizeB) | 0;
    const b = cur - a * sizeB;
    const d = dist[cur] + 1;
    const a18 = a * 18;
    const b18 = b * 18;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const n = tableA[a18 + m] * sizeB + tableB[b18 + m];
      if (dist[n] === 255) {
        dist[n] = d;
        queue[tail++] = n;
      }
    }
  }
  return dist;
}

export function buildPruneTables(mt: MoveTables): PruneTables {
  return {
    twistSlice: buildPrune(2187, 495, mt.twist, mt.slice, ALL_MOVES, 0, SLICE_SOLVED),
    flipSlice: buildPrune(2048, 495, mt.flip, mt.slice, ALL_MOVES, 0, SLICE_SOLVED),
    cornerSlice: buildPrune(40320, 24, mt.cornerPerm, mt.slicePerm, G1_MOVES, 0, 0),
    edgeSlice: buildPrune(40320, 24, mt.edgePerm, mt.slicePerm, G1_MOVES, 0, 0),
  };
}
