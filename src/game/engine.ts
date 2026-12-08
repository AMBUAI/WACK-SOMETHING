/**
 * Wack Something — core game engine (pure logic, no DOM).
 *
 * The board is ALWAYS an exact 5x5 grid: 25 holes, indexed 0..24 in
 * row-major order (0 = top-left, 24 = bottom-right).
 */

export const GRID_COLS = 5;
export const GRID_ROWS = 5;
export const HOLE_COUNT = GRID_COLS * GRID_ROWS; // exactly 25

export const ROUND_SECONDS = 60;
export const ROUND_MS = ROUND_SECONDS * 1000;

export const POINTS_PER_HIT = 10;

/** Highest number of moles that may ever share the board at once. */
export const MAX_CONCURRENT_MOLES = 4;

export type GameEvent =
  | { type: 'spawn'; hole: number; moleId: number }
  | { type: 'escape'; hole: number; moleId: number }
  | { type: 'hit'; hole: number; moleId: number; points: number; score: number }
  | { type: 'miss'; hole: number }
  | { type: 'end'; score: number; hits: number };

export type WhackResult =
  | { result: 'hit'; hole: number; moleId: number; points: number; score: number }
  | { result: 'miss'; hole: number }
  | { result: 'invalid' }
  | { result: 'ended' };

export interface ActiveMole {
  /** Unique per appearance — used to guarantee a mole can only be scored once. */
  readonly id: number;
  /** Hole index in 0..24. */
  readonly hole: number;
  readonly spawnedAt: number;
  readonly hideAt: number;
}

export interface Difficulty {
  /** 1..5, purely informational for the HUD. */
  readonly level: number;
  /** 0..1 ramp value. */
  readonly ramp: number;
  /** How long a mole stays up (ms). */
  readonly upTimeMs: number;
  /** Base delay between spawn attempts (ms). */
  readonly spawnIntervalMs: number;
  /** How many moles may be up at the same time. */
  readonly maxConcurrent: number;
}

export interface EngineOptions {
  /** Injectable RNG (0..1) so tests can be deterministic. Defaults to Math.random. */
  rng?: () => number;
  /** Called for every gameplay event. */
  onEvent?: (event: GameEvent) => void;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const round = (v: number): number => Math.round(v * 1000) / 1000;

/** Current score counts for 60%, elapsed time for 40% of the ramp. */
export const SCORE_FOR_MAX_DIFFICULTY = 320;

/** Guarantees the max dt used for a single frame, so a backgrounded tab cannot fast-forward the round. */
export const MAX_FRAME_MS = 250;

export function difficultyFor(score: number, elapsedMs: number): Difficulty {
  const scoreFactor = clamp01(Math.max(0, score) / SCORE_FOR_MAX_DIFFICULTY);
  const timeFactor = clamp01(elapsedMs / ROUND_MS);
  const ramp = clamp01(scoreFactor * 0.6 + timeFactor * 0.4);

  const upTimeMs = round(lerp(1600, 700, ramp));
  const spawnIntervalMs = round(lerp(700, 300, ramp));

  let maxConcurrent = 1;
  if (ramp >= 0.75) maxConcurrent = 4;
  else if (ramp >= 0.5) maxConcurrent = 3;
  else if (ramp >= 0.25) maxConcurrent = 2;

  const level = 1 + Math.min(4, Math.floor(ramp * 5));

  return { level, ramp, upTimeMs, spawnIntervalMs, maxConcurrent };
}

/** Row (0-based, top→bottom) of a hole index. */
export function holeRow(hole: number): number {
  return Math.floor(hole / GRID_COLS);
}

/** Column (0-based, left→right) of a hole index. */
export function holeCol(hole: number): number {
  return hole % GRID_COLS;
}

/** Builds a hole index from row/column, or -1 when outside the 5x5 board. */
export function holeIndex(row: number, col: number): number {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return -1;
  return row * GRID_COLS + col;
}

export function isHoleIndex(hole: number): boolean {
  return Number.isInteger(hole) && hole >= 0 && hole < HOLE_COUNT;
}

/** Small, fast, seedable PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class GameEngine {
  readonly totalHoles = HOLE_COUNT;
  readonly roundMs = ROUND_MS;

  score = 0;
  hits = 0;
  /** Taps on an empty (or already-whacked) hole — never penalised. */
  misses = 0;
  elapsedMs = 0;
  ended = false;

  private readonly rng: () => number;
  private onEvent?: (event: GameEvent) => void;
  private nextId = 1;
  private spawnTimer = 0;
  private readonly moles = new Map<number, ActiveMole>();
  private readonly holesUsed = new Set<number>();

  constructor(options: EngineOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.onEvent = options.onEvent;
    // First mole shows up quickly so the round starts with action.
    this.spawnTimer = 420;
  }

  get remainingMs(): number {
    return Math.max(0, ROUND_MS - this.elapsedMs);
  }

  /** Whole seconds on the HUD clock (60 → 0). */
  get remainingSeconds(): number {
    return Math.ceil(Math.max(0, ROUND_MS - this.elapsedMs) / 1000);
  }

  get difficulty(): Difficulty {
    return difficultyFor(this.score, this.elapsedMs);
  }

  get activeMoles(): ActiveMole[] {
    return Array.from(this.moles.values());
  }

  get activeCount(): number {
    return this.moles.size;
  }

  isHoleActive(hole: number): boolean {
    return this.moles.has(hole);
  }

  /** Every hole that has produced at least one mole this round (used by tests). */
  get holesEverUsed(): number[] {
    return Array.from(this.holesUsed).sort((a, b) => a - b);
  }

  setEventHandler(handler?: (event: GameEvent) => void): void {
    this.onEvent = handler;
  }

  private emit(event: GameEvent): void {
    this.onEvent?.(event);
  }

  /** Advances the simulation. dtMs is the real frame delta in milliseconds. */
  tick(dtMs: number): void {
    if (this.ended || !Number.isFinite(dtMs) || dtMs <= 0) return;

    const dt = Math.min(dtMs, MAX_FRAME_MS);
    this.elapsedMs += dt;

    // 1. Moles that outstayed their welcome go back into their hole.
    for (const mole of Array.from(this.moles.values())) {
      if (this.elapsedMs >= mole.hideAt) {
        this.moles.delete(mole.hole);
        this.emit({ type: 'escape', hole: mole.hole, moleId: mole.id });
      }
    }

    // 2. Round over?
    if (this.elapsedMs >= ROUND_MS) {
      this.elapsedMs = ROUND_MS;
      this.ended = true;
      for (const mole of Array.from(this.moles.values())) {
        this.moles.delete(mole.hole);
        this.emit({ type: 'escape', hole: mole.hole, moleId: mole.id });
      }
      this.emit({ type: 'end', score: this.score, hits: this.hits });
      return;
    }

    // 3. Spawning.
    const difficulty = this.difficulty;
    this.spawnTimer -= dt;

    if (this.spawnTimer <= 0) {
      if (this.moles.size < difficulty.maxConcurrent) {
        this.spawnMole(difficulty);
        // Jittered delay keeps the rhythm unpredictable but bounded.
        this.spawnTimer = difficulty.spawnIntervalMs * (0.78 + 0.44 * this.rng());
      } else {
        // Board is full — check again shortly instead of waiting a whole interval.
        this.spawnTimer = 90;
      }
    }
  }

  private spawnMole(difficulty: Difficulty): ActiveMole | null {
    const free: number[] = [];
    for (let hole = 0; hole < HOLE_COUNT; hole += 1) {
      if (!this.moles.has(hole)) free.push(hole);
    }
    if (free.length === 0) return null;

    const pick = Math.min(free.length - 1, Math.floor(this.rng() * free.length));
    const hole = free[pick];
    const mole: ActiveMole = {
      id: this.nextId,
      hole,
      spawnedAt: this.elapsedMs,
      hideAt: this.elapsedMs + difficulty.upTimeMs,
    };
    this.nextId += 1;
    this.moles.set(hole, mole);
    this.holesUsed.add(hole);
    this.emit({ type: 'spawn', hole, moleId: mole.id });
    return mole;
  }

  /**
   * Handles a tap on a hole.
   * - hit: a mole was up in that hole → score once, the mole is removed immediately.
   * - miss: empty hole (or a mole already whacked) → no points, no penalty, no crash.
   */
  whack(hole: number): WhackResult {
    if (!isHoleIndex(hole)) return { result: 'invalid' };
    if (this.ended) return { result: 'ended' };

    const mole = this.moles.get(hole);
    if (!mole) {
      this.misses += 1;
      this.emit({ type: 'miss', hole });
      return { result: 'miss', hole };
    }

    // Remove first: a second tap on the same hole can never score again.
    this.moles.delete(hole);
    this.hits += 1;
    this.score += POINTS_PER_HIT;
    this.emit({
      type: 'hit',
      hole,
      moleId: mole.id,
      points: POINTS_PER_HIT,
      score: this.score,
    });
    return {
      result: 'hit',
      hole,
      moleId: mole.id,
      points: POINTS_PER_HIT,
      score: this.score,
    };
  }
}
