import { memo } from 'react';
import { POINTS_PER_HIT } from '../game/engine';

export interface HoleProps {
  hole: number;
  moleId: number | null;
  leaving: boolean;
  hasPop: boolean;
  shake: boolean;
  moleUri: string;
  onWhack: (hole: number) => void;
}

/**
 * One of the 25 holes. Moles are clipped to their own cell, so a mole can never
 * be drawn outside the 5x5 board — and every cell stays a big touch target.
 */
export const Hole = memo(function Hole({
  hole,
  moleId,
  leaving,
  hasPop,
  shake,
  moleUri,
  onWhack,
}: HoleProps) {
  const isHot = moleId !== null && !leaving;
  const classes = ['cell', isHot ? 'cell--hot' : '', shake ? 'cell--shake' : ''].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      className={classes}
      data-hole={hole}
      data-active={isHot ? 'true' : 'false'}
      aria-label={isHot ? `Mole up in hole ${hole + 1}` : `Empty hole ${hole + 1}`}
      onPointerDown={(event) => {
        event.preventDefault();
        onWhack(hole);
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="pit" />
      {moleId !== null ? (
        <span className="mole-clip">
          <img
            key={moleId}
            className={leaving ? 'mole mole--leaving' : 'mole mole--up'}
            src={moleUri}
            alt=""
            draggable={false}
            decoding="async"
          />
        </span>
      ) : null}
      {hasPop ? <span className="hit-flash" /> : null}
      <span className="mound" />
      {hasPop ? <span className="hit-pop">+{POINTS_PER_HIT}</span> : null}
    </button>
  );
});
