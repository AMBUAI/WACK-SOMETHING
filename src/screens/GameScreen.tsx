import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameEngine, HOLE_COUNT, ROUND_SECONDS, type GameEvent } from '../game/engine';
import { audio } from '../audio/GameAudio';
import { haptic } from '../native/haptics';
import type { Settings } from '../state/store';
import { useElementSize } from '../hooks/useElementSize';
import { Hole } from '../components/Hole';

interface GameScreenProps {
  moleUri: string;
  bestScore: number;
  settings: Settings;
  /** Called once when the round is over (timer finished or the player quit). */
  onRoundEnd: (score: number) => void;
}

interface RenderMole {
  id: number;
  hole: number;
  leaving: boolean;
  removeAt: number;
}

interface Pop {
  hole: number;
  dieAt: number;
}

interface View {
  moles: RenderMole[];
  pops: Pop[];
  shakeHole: number;
}

const EMPTY_VIEW: View = { moles: [], pops: [], shakeHole: -1 };
const MOLE_EXIT_MS = 180;
const POP_MS = 680;
const SHAKE_MS = 190;

function sameView(a: View, b: View): boolean {
  if (a.shakeHole !== b.shakeHole) return false;
  if (a.moles.length !== b.moles.length || a.pops.length !== b.pops.length) return false;
  for (let i = 0; i < a.moles.length; i += 1) {
    const x = a.moles[i];
    const y = b.moles[i];
    if (x.id !== y.id || x.hole !== y.hole || x.leaving !== y.leaving) return false;
  }
  for (let i = 0; i < a.pops.length; i += 1) {
    if (a.pops[i].hole !== b.pops[i].hole) return false;
  }
  return true;
}

/** The 60 second round on the exact 5x5 board. */
export function GameScreen({ moleUri, bestScore, settings, onRoundEnd }: GameScreenProps) {
  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) engineRef.current = new GameEngine();
  const engine = engineRef.current;

  const { ref: wrapRef, size } = useElementSize<HTMLDivElement>();

  const [view, setView] = useState<View>(EMPTY_VIEW);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [ramp, setRamp] = useState(0);

  const viewRef = useRef<View>(EMPTY_VIEW);
  const eventsRef = useRef<GameEvent[]>([]);
  const scoreRef = useRef(0);
  const secondsRef = useRef(ROUND_SECONDS);
  const rampRef = useRef(0);
  const shakeRef = useRef<{ hole: number; until: number }>({ hole: -1, until: 0 });
  const syncRef = useRef<(now: number) => void>(() => {});
  const doneRef = useRef(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // ---- single frame loop -------------------------------------------------
  useEffect(() => {
    engine.setEventHandler((event) => {
      eventsRef.current.push(event);
    });

    syncRef.current = (now: number) => {
      const prev = viewRef.current;
      const activeByHole = new Map<number, number>();
      for (const mole of engine.activeMoles) activeByHole.set(mole.hole, mole.id);

      const nextMoles: RenderMole[] = [];
      for (const [hole, id] of activeByHole) {
        nextMoles.push({ id, hole, leaving: false, removeAt: 0 });
      }
      for (const mole of prev.moles) {
        if (activeByHole.has(mole.hole)) continue; // hole already reused by a new mole
        if (!mole.leaving) {
          nextMoles.push({ ...mole, leaving: true, removeAt: now + MOLE_EXIT_MS });
        } else if (mole.removeAt > now) {
          nextMoles.push(mole);
        }
      }

      const nextPops = prev.pops.filter((pop) => pop.dieAt > now);
      const shakeHole = shakeRef.current.until > now ? shakeRef.current.hole : -1;

      const next: View = { moles: nextMoles, pops: nextPops, shakeHole };
      if (!sameView(prev, next)) {
        viewRef.current = next;
        setView(next);
      }

      if (engine.score !== scoreRef.current) {
        scoreRef.current = engine.score;
        setScore(engine.score);
      }
      if (engine.remainingSeconds !== secondsRef.current) {
        secondsRef.current = engine.remainingSeconds;
        setTimeLeft(engine.remainingSeconds);
      }
      const nextRamp = engine.difficulty.ramp;
      if (Math.abs(nextRamp - rampRef.current) > 0.02) {
        rampRef.current = nextRamp;
        setRamp(nextRamp);
      }
    };

    let raf = 0;
    let last = performance.now();

    const schedule = (callback: (time: number) => void): number => {
      if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback);
      return window.setTimeout(() => callback(performance.now()), 16);
    };
    const unschedule = (handle: number): void => {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle);
      else window.clearTimeout(handle);
    };

    const step = (now: number) => {
      const dt = now - last;
      last = now;

      engine.tick(dt);

      // Drain gameplay events.
      const events = eventsRef.current;
      if (events.length) {
        eventsRef.current = [];
        for (const event of events) {
          if (event.type === 'hit') {
            const existing = viewRef.current.pops.filter((pop) => pop.hole !== event.hole && pop.dieAt > now);
            existing.push({ hole: event.hole, dieAt: now + POP_MS });
            viewRef.current = { ...viewRef.current, pops: existing };
            audio.play('hit');
            void haptic('hit', settingsRef.current.vibration);
          } else if (event.type === 'miss') {
            shakeRef.current = { hole: event.hole, until: now + SHAKE_MS };
            audio.play('miss');
            void haptic('miss', settingsRef.current.vibration);
          }
        }
      }

      syncRef.current(now);

      if (engine.ended || doneRef.current) {
        if (!doneRef.current) {
          doneRef.current = true;
          audio.play('gameover');
          void haptic('gameover', settingsRef.current.vibration);
          onRoundEnd(engine.score);
        }
        return;
      }
      raf = schedule(step);
    };

    raf = schedule(step);
    return () => {
      unschedule(raf);
      engine.setEventHandler(undefined);
    };
    // Runs once per round; a fresh GameScreen is mounted for every round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleWhack = useCallback(
    (hole: number) => {
      engine.whack(hole);
      // Immediate sync so a hit is visible on the very same tap.
      syncRef.current(performance.now());
    },
    [engine],
  );

  const handleQuit = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onRoundEnd(engine.score);
  }, [engine, onRoundEnd]);

  const boardSize = useMemo(() => {
    // Falls back to the viewport when the wrapper has not been measured yet
    // (first paint, or a WebView that reports a zero-size box).
    const width = size.width > 0 ? size.width : Math.max(240, window.innerWidth - 28);
    const height = size.height > 0 ? size.height : Math.max(240, window.innerHeight - 300);
    return Math.max(180, Math.floor(Math.min(width, height)));
  }, [size]);

  const moleByHole = useMemo(() => {
    const map = new Map<number, RenderMole>();
    for (const mole of view.moles) map.set(mole.hole, mole);
    return map;
  }, [view.moles]);

  const popHoles = useMemo(() => new Set(view.pops.map((pop) => pop.hole)), [view.pops]);

  const displayBest = Math.max(bestScore, score);
  const lowTime = timeLeft <= 10;

  return (
    <div className="screen">
      <div className="topbar">
        <span className="badge badge--amber">Wack Something</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={handleQuit} aria-label="Quit round">
          Quit
        </button>
      </div>

      <div className="hud">
        <div className="stat">
          <div className="stat__label">Score</div>
          <div className="stat__value">{score}</div>
        </div>
        <div className={lowTime ? 'stat stat--time is-low' : 'stat stat--time'}>
          <div className="stat__label">Time</div>
          <div className="stat__value">{timeLeft}</div>
        </div>
        <div className="stat">
          <div className="stat__label">Best</div>
          <div className="stat__value">{displayBest}</div>
        </div>
      </div>

      <div className="speed">
        <span>Speed</span>
        <span className="speed__track">
          <span
            className="speed__fill"
            style={{ display: 'block', height: '100%', transform: `scaleX(${Math.max(0.02, ramp)})` }}
          />
        </span>
      </div>

      <div className="board-wrap" ref={wrapRef}>
        {boardSize > 0 ? (
          <div className="board" style={{ width: boardSize, height: boardSize }} data-testid="board">
            {Array.from({ length: HOLE_COUNT }, (_, hole) => {
              const mole = moleByHole.get(hole);
              return (
                <Hole
                  key={hole}
                  hole={hole}
                  moleId={mole ? mole.id : null}
                  leaving={mole ? mole.leaving : false}
                  hasPop={popHoles.has(hole)}
                  shake={view.shakeHole === hole}
                  moleUri={moleUri}
                  onWhack={handleWhack}
                />
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
