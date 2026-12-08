import { describe, expect, it } from 'vitest';
import {
  GameEngine,
  GRID_COLS,
  GRID_ROWS,
  HOLE_COUNT,
  MAX_FRAME_MS,
  POINTS_PER_HIT,
  ROUND_MS,
  ROUND_SECONDS,
  difficultyFor,
  holeCol,
  holeIndex,
  holeRow,
  isHoleIndex,
  mulberry32,
  type GameEvent,
} from './engine';

const FRAME = 16;

function simulate(engine: GameEngine, durationMs: number, onFrame?: (engine: GameEngine) => void) {
  let elapsed = 0;
  while (elapsed < durationMs && !engine.ended) {
    engine.tick(FRAME);
    elapsed += FRAME;
    onFrame?.(engine);
  }
  return elapsed;
}

function collectEvents(engine: GameEngine): GameEvent[] {
  const events: GameEvent[] = [];
  engine.setEventHandler((event) => events.push(event));
  return events;
}

describe('board geometry', () => {
  it('is an exact 5x5 grid of 25 holes', () => {
    expect(GRID_COLS).toBe(5);
    expect(GRID_ROWS).toBe(5);
    expect(HOLE_COUNT).toBe(25);
    expect(new GameEngine().totalHoles).toBe(25);
  });

  it('maps every hole to a unique row/column pair', () => {
    const seen = new Set<string>();
    for (let hole = 0; hole < HOLE_COUNT; hole += 1) {
      const row = holeRow(hole);
      const col = holeCol(hole);
      expect(row).toBeGreaterThanOrEqual(0);
      expect(row).toBeLessThan(GRID_ROWS);
      expect(col).toBeGreaterThanOrEqual(0);
      expect(col).toBeLessThan(GRID_COLS);
      expect(holeIndex(row, col)).toBe(hole);
      seen.add(`${row},${col}`);
    }
    expect(seen.size).toBe(25);
  });

  it('rejects positions outside the board', () => {
    expect(holeIndex(5, 0)).toBe(-1);
    expect(holeIndex(0, 5)).toBe(-1);
    expect(holeIndex(-1, -1)).toBe(-1);
    expect(isHoleIndex(24)).toBe(true);
    expect(isHoleIndex(25)).toBe(false);
    expect(isHoleIndex(-1)).toBe(false);
    expect(isHoleIndex(2.5)).toBe(false);
  });
});

describe('spawning', () => {
  it('never spawns outside the 25 holes and never twice in the same hole', () => {
    for (let seed = 1; seed <= 4; seed += 1) {
      const engine = new GameEngine({ rng: mulberry32(seed) });
      const events = collectEvents(engine);
      let overCapacity = 0;
      let duplicateHole = 0;
      let strayHole = 0;

      simulate(engine, ROUND_MS, (current) => {
        const holes = current.activeMoles.map((mole) => mole.hole);
        if (new Set(holes).size !== holes.length) duplicateHole += 1;
        if (holes.some((hole) => !isHoleIndex(hole))) strayHole += 1;
        if (current.activeCount > current.difficulty.maxConcurrent) overCapacity += 1;
      });

      expect(duplicateHole).toBe(0);
      expect(strayHole).toBe(0);
      expect(overCapacity).toBe(0);

      const spawns = events.filter((event) => event.type === 'spawn');
      expect(spawns.length).toBeGreaterThan(20);

      const ids = new Set<number>();
      for (const spawn of spawns) {
        if (spawn.type !== 'spawn') continue;
        expect(isHoleIndex(spawn.hole)).toBe(true);
        ids.add(spawn.moleId);
      }
      expect(ids.size).toBe(spawns.length);
    }
  });

  it('reaches every one of the 25 holes over a few rounds', () => {
    const union = new Set<number>();
    for (let seed = 1; seed <= 6; seed += 1) {
      const engine = new GameEngine({ rng: mulberry32(seed * 977) });
      simulate(engine, ROUND_MS, (current) => {
        for (const mole of current.activeMoles) current.whack(mole.hole);
      });
      for (const hole of engine.holesEverUsed) union.add(hole);
    }
    expect(union.size).toBe(25);
  });

  it('keeps a mole up for exactly the current difficulty window, then hides it', () => {
    const engine = new GameEngine({ rng: mulberry32(7) });
    const events = collectEvents(engine);

    engine.tick(FRAME);
    simulate(engine, 1000);

    const spawn = events.find((event) => event.type === 'spawn');
    expect(spawn?.type).toBe('spawn');
    if (spawn?.type !== 'spawn') return;

    const idleUpTime = difficultyFor(0, 0).upTimeMs;
    expect(idleUpTime).toBe(1600);

    // Let it time out without whacking it.
    simulate(engine, idleUpTime + 200);
    const escape = events.find((event) => event.type === 'escape' && event.hole === spawn.hole);
    expect(escape).toBeDefined();
    expect(engine.isHoleActive(spawn.hole)).toBe(false);
  });
});

describe('scoring', () => {
  it('scores every visible mole exactly once', () => {
    const engine = new GameEngine({ rng: mulberry32(3) });
    simulate(engine, 600); // let the first mole appear

    const mole = engine.activeMoles[0];
    expect(mole).toBeDefined();

    const first = engine.whack(mole.hole);
    expect(first.result).toBe('hit');
    expect(engine.score).toBe(POINTS_PER_HIT);
    expect(engine.hits).toBe(1);

    // Repeated taps on the same spot must not score again.
    const second = engine.whack(mole.hole);
    expect(second.result).toBe('miss');
    expect(engine.score).toBe(POINTS_PER_HIT);
    expect(engine.hits).toBe(1);
    expect(engine.misses).toBe(1);
  });

  it('ignores taps on empty holes without crashing or penalising', () => {
    const engine = new GameEngine({ rng: mulberry32(11) });
    simulate(engine, 100);

    for (let hole = 0; hole < HOLE_COUNT; hole += 1) {
      if (engine.isHoleActive(hole)) continue;
      const result = engine.whack(hole);
      expect(result.result).toBe('miss');
    }
    expect(engine.score).toBe(0);
    expect(engine.misses).toBeGreaterThan(0);
  });

  it('rejects invalid hole indices', () => {
    const engine = new GameEngine();
    for (const hole of [-1, 25, 100, 1.5, NaN]) {
      expect(engine.whack(hole).result).toBe('invalid');
    }
    expect(engine.score).toBe(0);
    expect(engine.misses).toBe(0);
  });

  it('keeps score consistent with the number of hits', () => {
    const engine = new GameEngine({ rng: mulberry32(42) });
    let taps = 0;
    simulate(engine, ROUND_MS, (current) => {
      for (const mole of current.activeMoles) {
        const result = current.whack(mole.hole);
        if (result.result === 'hit') taps += 1;
      }
    });
    expect(engine.hits).toBe(taps);
    expect(engine.score).toBe(taps * POINTS_PER_HIT);
  });
});

describe('round timing', () => {
  it('is a 60 second round that stops exactly at zero', () => {
    expect(ROUND_SECONDS).toBe(60);
    const engine = new GameEngine({ rng: mulberry32(5) });
    const events = collectEvents(engine);

    simulate(engine, ROUND_MS + 2000);

    expect(engine.ended).toBe(true);
    expect(engine.remainingMs).toBe(0);
    expect(engine.remainingSeconds).toBe(0);
    expect(engine.elapsedMs).toBe(ROUND_MS);
    expect(events.filter((event) => event.type === 'end')).toHaveLength(1);
    expect(engine.activeCount).toBe(0);
  });

  it('freezes once the round is over', () => {
    const engine = new GameEngine({ rng: mulberry32(9) });
    simulate(engine, ROUND_MS + 100);
    const events = collectEvents(engine);
    const scoreBefore = engine.score;

    engine.tick(FRAME);
    engine.whack(0);

    expect(engine.elapsedMs).toBe(ROUND_MS);
    expect(engine.score).toBe(scoreBefore);
    expect(events).toHaveLength(0);
  });

  it('counts the clock down one second at a time', () => {
    const engine = new GameEngine();
    expect(engine.remainingSeconds).toBe(60);
    simulate(engine, 1000);
    expect(engine.remainingSeconds).toBe(59);
    simulate(engine, 1000);
    expect(engine.remainingSeconds).toBe(58);
  });

  it('ignores a single oversized frame so a backgrounded app cannot fast-forward', () => {
    const engine = new GameEngine();
    engine.tick(5000);
    expect(engine.elapsedMs).toBe(MAX_FRAME_MS);
  });

  it('ignores zero, negative and NaN deltas', () => {
    const engine = new GameEngine();
    engine.tick(0);
    engine.tick(-50);
    engine.tick(Number.NaN);
    expect(engine.elapsedMs).toBe(0);
  });
});

describe('difficulty curve', () => {
  it('ramps from slow to fast and stays inside the level range', () => {
    const idle = difficultyFor(0, 0);
    const mid = difficultyFor(160, ROUND_MS / 2);
    const maxed = difficultyFor(320, ROUND_MS);

    expect(idle.upTimeMs).toBeGreaterThan(mid.upTimeMs);
    expect(mid.upTimeMs).toBeGreaterThan(maxed.upTimeMs);
    expect(idle.spawnIntervalMs).toBeGreaterThan(mid.spawnIntervalMs);
    expect(mid.spawnIntervalMs).toBeGreaterThan(maxed.spawnIntervalMs);
    expect(idle.maxConcurrent).toBe(1);
    expect(maxed.maxConcurrent).toBe(4);
    expect(idle.level).toBe(1);
    expect(maxed.level).toBe(5);
  });

  it('is monotonic over time for any fixed score', () => {
    for (let score = 0; score <= 640; score += 40) {
      let previousUpTime = Infinity;
      let previousInterval = Infinity;
      let previousConcurrent = 0;
      for (let t = 0; t <= ROUND_MS; t += 2000) {
        const difficulty = difficultyFor(score, t);
        expect(difficulty.upTimeMs).toBeLessThanOrEqual(previousUpTime);
        expect(difficulty.spawnIntervalMs).toBeLessThanOrEqual(previousInterval);
        expect(difficulty.maxConcurrent).toBeGreaterThanOrEqual(previousConcurrent);
        previousUpTime = difficulty.upTimeMs;
        previousInterval = difficulty.spawnIntervalMs;
        previousConcurrent = difficulty.maxConcurrent;
      }
    }
  });

  it('is monotonic over the score for any fixed moment', () => {
    for (let t = 0; t <= ROUND_MS; t += 2000) {
      let previousUpTime = Infinity;
      let previousInterval = Infinity;
      let previousConcurrent = 0;
      let previousLevel = 0;
      for (let score = 0; score <= 640; score += 20) {
        const difficulty = difficultyFor(score, t);
        expect(difficulty.upTimeMs).toBeLessThanOrEqual(previousUpTime);
        expect(difficulty.spawnIntervalMs).toBeLessThanOrEqual(previousInterval);
        expect(difficulty.maxConcurrent).toBeGreaterThanOrEqual(previousConcurrent);
        expect(difficulty.level).toBeGreaterThanOrEqual(previousLevel);
        expect(difficulty.level).toBeGreaterThanOrEqual(1);
        expect(difficulty.level).toBeLessThanOrEqual(5);
        expect(difficulty.ramp).toBeGreaterThanOrEqual(0);
        expect(difficulty.ramp).toBeLessThanOrEqual(1);
        previousUpTime = difficulty.upTimeMs;
        previousInterval = difficulty.spawnIntervalMs;
        previousConcurrent = difficulty.maxConcurrent;
        previousLevel = difficulty.level;
      }
    }
  });

  it('reaches the fastest settings after a strong round', () => {
    const engine = new GameEngine({ rng: mulberry32(1234) });
    // A perfect player: every visible mole is tapped on the next frame.
    simulate(engine, ROUND_MS, (current) => {
      for (const mole of current.activeMoles) current.whack(mole.hole);
    });

    expect(engine.hits).toBeGreaterThan(40);
    expect(engine.score).toBe(engine.hits * POINTS_PER_HIT);
    expect(engine.difficulty.spawnIntervalMs).toBe(300);
    expect(engine.difficulty.upTimeMs).toBe(700);
    expect(engine.difficulty.maxConcurrent).toBe(4);
  });

  it('counts more spawns in the last quarter than in the first', () => {
    const engine = new GameEngine({ rng: mulberry32(777) });
    const spawnsAt: number[] = [];
    engine.setEventHandler((event) => {
      if (event.type === 'spawn') spawnsAt.push(engine.elapsedMs);
    });

    simulate(engine, ROUND_MS, (current) => {
      for (const mole of current.activeMoles) current.whack(mole.hole);
    });

    const quarter = ROUND_MS / 4;
    const first = spawnsAt.filter((t) => t <= quarter).length;
    const last = spawnsAt.filter((t) => t > ROUND_MS - quarter).length;
    expect(first).toBeGreaterThan(0);
    expect(last).toBeGreaterThan(first);
  });

  it('puts more than one mole on the board at higher difficulty', () => {
    const engine = new GameEngine({ rng: mulberry32(21) });
    engine.score = 320; // as if the player already scored 32 hits

    let peak = 0;
    simulate(engine, 30000, (current) => {
      current.score = 320; // pin the score so only spawn rules are measured
      peak = Math.max(peak, current.activeCount);
    });

    expect(engine.difficulty.maxConcurrent).toBe(4);
    expect(peak).toBeGreaterThanOrEqual(2);
    expect(peak).toBeLessThanOrEqual(4);
  });

  it('keeps a single mole on the board at the very start', () => {
    const engine = new GameEngine({ rng: mulberry32(21) });
    let peak = 0;
    simulate(engine, 3000, (current) => {
      peak = Math.max(peak, current.activeCount);
    });
    expect(engine.difficulty.maxConcurrent).toBe(1);
    expect(peak).toBe(1);
  });
});

describe('randomness', () => {
  it('is deterministic for a given seed', () => {
    const run = () => {
      const engine = new GameEngine({ rng: mulberry32(99) });
      const holes: number[] = [];
      simulate(engine, 20000, (current) => {
        for (const mole of current.activeMoles) {
          holes.push(mole.hole);
          current.whack(mole.hole);
        }
      });
      return holes.join(',');
    };
    expect(run()).toBe(run());
  });

  it('spreads moles over many different holes', () => {
    const engine = new GameEngine({ rng: mulberry32(555) });
    simulate(engine, ROUND_MS, (current) => {
      for (const mole of current.activeMoles) current.whack(mole.hole);
    });
    expect(engine.holesEverUsed.length).toBeGreaterThan(15);
  });
});

describe('mulberry32', () => {
  it('produces values in [0, 1)', () => {
    const rng = mulberry32(2026);
    for (let i = 0; i < 500; i += 1) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
