# make.fun entry — "Build the best Rubik's Cube solver, 29 November 2026"

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/77Lynn/makefun-rubiks-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/77Lynn/makefun-rubiks-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A two-phase (Kociemba) Rubik's Cube solver written from scratch in
TypeScript, Node 22 standard library only.

## How it works

For every instance in the input directory the program reads
`<id>/cube.txt` — a 54-letter facelet string (U, R, F, D, L, B) —
and writes a solving move sequence in the half-turn metric to
`<output>/<id>/solution.txt`.

- `src/cubie.ts` — the cubie cube (corner/edge permutation and
  orientation), the six basic moves, facelet ⇄ cubie conversion.
- `src/coords.ts` — the phase coordinates (twist, flip, UD-slice;
  then corner permutation, UD-edge permutation, slice permutation)
  and their move tables, all generated programmatically at startup.
- `src/tables.ts` — BFS pruning tables for both phases, also
  generated at startup (~1 s), so the repository ships no bulky
  precomputed data and stays far under the size cap.
- `src/solve.ts` — IDA* search in both phases with canonical
  move-order pruning and seam merging, plus an improving search
  that runs on both the cube and its inverse under a deterministic
  node budget (12M nodes per direction). No clock is ever read:
  two executions produce byte-identical answers.

On the kit's practice set (par 14–16) it averages **19.4 moves**
per cube, scores **666,633** against the house two-phase baseline's
564,967, and finishes a full 10-cube run in about 14 seconds of the
60-second wall.

## Run

```
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Without the environment variables it reads `/input` and writes
`/output`, as in the grading sandbox.

MIT licensed — see `LICENSE`.

---

Entered on [make.fun](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129).
