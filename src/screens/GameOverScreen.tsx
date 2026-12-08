import { Button } from '../components/Button';
import { MoleAvatar } from '../components/MoleAvatar';

interface GameOverScreenProps {
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  moleUri: string;
  onPlayAgain: () => void;
  onDashboard: () => void;
}

export function GameOverScreen({
  score,
  bestScore,
  isNewRecord,
  moleUri,
  onPlayAgain,
  onDashboard,
}: GameOverScreenProps) {
  return (
    <div className="screen gameover">
      <h2 className="screen__title">Time&apos;s up!</h2>
      {isNewRecord ? <span className="new-record">New best score</span> : null}
      <div className="gameover__score">{score}</div>
      <div className="panel" style={{ textAlign: 'center' }}>
        <div className="stat__label">Best score</div>
        <div className="stat__value">{bestScore}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <MoleAvatar uri={moleUri} size={110} />
      </div>

      <div className="menu">
        <Button hero block onClick={onPlayAgain}>
          Play again
        </Button>
        <Button variant="ghost" block onClick={onDashboard}>
          Dashboard
        </Button>
      </div>

      <div className="dev-tag">
        Developed by <span className="dev-tag__brand">PRAKALP STUDIOS</span>
      </div>
    </div>
  );
}
