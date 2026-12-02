// coords.ts — the coordinates of the two-phase algorithm and their move
// tables, generated programmatically at startup from representative cubie
// cubes (never shipped as data, so the repository stays small).
//
// Phase 1 coordinates: twist (corner orientation, 3^7), flip (edge
// orientation, 2^11) and slice (the positions of the four UD-slice edges
// FR, FL, BL, BR among the twelve edge positions, (12 choose 4) in colex
// order; the solved value is 494, slice edges home in positions 8..11).
// Phase 2 coordinates (for cubes in the subgroup G1): cornerPerm (8!),
// edgePerm (permutation of the eight UD edges, 8!) and slicePerm
// (permutation of the four slice edges inside their positions, 4!).
// Permutations use factorial (Lehmer) codes, the identity coding to 0.

import { MOVES, multiplyInto, solvedCubie } from './cubie.ts';
import type { Cubie } from './cubie.ts';

export const ALL_MOVES: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
/** The ten moves that keep a cube inside G1: U, U2, U', D, D2, D', R2, F2, L2, B2. */
export const G1_MOVES: number[] = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

export const SLICE_SOLVED = 494;

// --- twist: corner orientation ---

export function getTwist(co: number[]): number {
  let a = 0;
  for (let i = 0; i < 7; i++) a = a * 3 + co[i];
  return a;
}

export function setTwist(co: number[], idx: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    co[i] = idx % 3;
    sum += co[i];
    idx = (idx / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
}

// --- flip: edge orientation ---

export function getFlip(eo: number[]): number {
  let a = 0;
  for (let i = 0; i < 11; i++) a = a * 2 + eo[i];
  return a;
}

export function setFlip(eo: number[], idx: number): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    eo[i] = idx % 2;
    sum += eo[i];
    idx = (idx / 2) | 0;
  }
  eo[11] = sum % 2;
}

// --- slice: positions of the slice edges, colex code of the 4-subset ---

const CNK: number[][] = (() => {
  const t: number[][] = [];
  for (let n = 0; n <= 12; n++) {
    t.push(new Array<number>(13).fill(0));
    t[n][0] = 1;
    for (let k = 1; k <= n && k <= 12; k++) t[n][k] = t[n - 1][k - 1] + t[n - 1][k];
  }
  return t;
})();

const cnk = (n: number, k: number): number => (k < 0 || k > n || n < 0 ? 0 : CNK[n][k]);

export function getSlice(ep: number[]): number {
  let code = 0;
  let k = 0;
  for (let p = 0; p < 12; p++) {
    if (ep[p] >= 8) {
      k++;
      code += cnk(p, k);
    }
  }
  return code;
}

export function setSlice(ep: number[], code: number): void {
  const pos: number[] = [];
  let hi = 11;
  for (let k = 4; k >= 1; k--) {
    let p = hi;
    while (cnk(p, k) > code) p--;
    pos.push(p);
    code -= cnk(p, k);
    hi = p - 1;
  }
  pos.reverse();
  let ud = 0;
  let sl = 8;
  let q = 0;
  for (let p = 0; p < 12; p++) {
    if (q < 4 && pos[q] === p) {
      ep[p] = sl++;
      q++;
    } else {
      ep[p] = ud++;
    }
  }
}

// --- permutations: factorial (Lehmer) codes ---

export function getPerm(a: ArrayLike<number>, n: number): number {
  let code = 0;
  for (let i = 0; i < n - 1; i++) {
    let cnt = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) cnt++;
    code = code * (n - i) + cnt;
  }
  return code;
}

export function setPerm(a: number[], n: number, code: number): void {
  const cnt = new Array<number>(n).fill(0);
  for (let i = n - 2; i >= 0; i--) {
    cnt[i] = code % (n - i);
    code = (code / (n - i)) | 0;
  }
  const avail = new Array<number>(n);
  for (let i = 0; i < n; i++) avail[i] = i;
  for (let i = 0; i < n; i++) {
    a[i] = avail[cnt[i]];
    avail.splice(cnt[i], 1);
  }
}

/** Corner permutation coordinate (all eight corners). */
export const getCornerPerm = (cp: number[]): number => getPerm(cp, 8);
/** UD-edge permutation coordinate: the permutation in ep[0..7] of a G1 cube. */
export const getEdgePerm = (ep: number[]): number => getPerm(ep, 8);
/** Slice-edge permutation coordinate: ep[8..11] shifted down by 8, in a G1 cube. */
export function getSlicePerm(ep: number[]): number {
  return getPerm([ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8], 4);
}

// --- move tables ---

export interface MoveTables {
  twist: Uint16Array;
  flip: Uint16Array;
  slice: Uint16Array;
  cornerPerm: Uint16Array;
  edgePerm: Uint16Array;
  slicePerm: Uint16Array;
}

/**
 * Builds every move table by taking, for each coordinate value, a
 * representative cubie cube with that coordinate, applying each move with
 * the cubie multiply, and reading the coordinate back. The phase-2 tables
 * are filled for the G1 moves only (the other slots are never read).
 */
export function buildMoveTables(): MoveTables {
  const rep: Cubie = solvedCubie();
  const out: Cubie = solvedCubie();

  const twist = new Uint16Array(2187 * 18);
  for (let t = 0; t < 2187; t++) {
    const c = solvedCubie();
    setTwist(c.co, t);
    for (let m = 0; m < 18; m++) {
      multiplyInto(out, c, MOVES[m]);
      twist[t * 18 + m] = getTwist(out.co);
    }
  }

  const flip = new Uint16Array(2048 * 18);
  for (let t = 0; t < 2048; t++) {
    const c = solvedCubie();
    setFlip(c.eo, t);
    for (let m = 0; m < 18; m++) {
      multiplyInto(out, c, MOVES[m]);
      flip[t * 18 + m] = getFlip(out.eo);
    }
  }

  const slice = new Uint16Array(495 * 18);
  for (let t = 0; t < 495; t++) {
    const c = solvedCubie();
    setSlice(c.ep, t);
    for (let m = 0; m < 18; m++) {
      multiplyInto(out, c, MOVES[m]);
      slice[t * 18 + m] = getSlice(out.ep);
    }
  }

  // Permutation tables: compose the representative permutation array with
  // the move's permutation array directly (B[to] = A[P[to]]), which is the
  // cubie multiply restricted to the permutation part.
  const cornerPerm = new Uint16Array(40320 * 18);
  {
    const a = new Array<number>(8);
    const b = new Array<number>(8);
    for (let t = 0; t < 40320; t++) {
      setPerm(a, 8, t);
      for (const m of G1_MOVES) {
        const p = MOVES[m].cp;
        for (let to = 0; to < 8; to++) b[to] = a[p[to]];
        cornerPerm[t * 18 + m] = getPerm(b, 8);
      }
    }
  }

  const edgePerm = new Uint16Array(40320 * 18);
  {
    const a = new Array<number>(12);
    const b = new Array<number>(8);
    for (let t = 0; t < 40320; t++) {
      setPerm(a, 8, t); // a[0..7] is the UD permutation; a[8..11] unused
      for (let i = 0; i < 8; i++) a[8 + i] = 8 + i;
      for (const m of G1_MOVES) {
        const p = MOVES[m].ep;
        for (let to = 0; to < 8; to++) b[to] = a[p[to]];
        edgePerm[t * 18 + m] = getPerm(b, 8);
      }
    }
  }

  const slicePerm = new Uint16Array(24 * 18);
  {
    const a = new Array<number>(4);
    const b = new Array<number>(4);
    for (let t = 0; t < 24; t++) {
      setPerm(a, 4, t);
      for (const m of G1_MOVES) {
        const p = MOVES[m].ep;
        // In a G1 move, slice positions 8..11 map among themselves.
        for (let to = 0; to < 4; to++) b[to] = a[p[8 + to] - 8];
        slicePerm[t * 18 + m] = getPerm(b, 4);
      }
    }
  }

  void rep;
  return { twist, flip, slice, cornerPerm, edgePerm, slicePerm };
}
