import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { MoleAvatar } from '../components/MoleAvatar';
import type { MoleKind } from '../state/store';

interface DashboardScreenProps {
  moleUri: string;
  moleKind: MoleKind;
  bestScore: number;
  onPlay: () => void;
  onCustomize: () => void;
  onSettings: () => void;
}

export function DashboardScreen({
  moleUri,
  moleKind,
  bestScore,
  onPlay,
  onCustomize,
  onSettings,
}: DashboardScreenProps) {
  const [isFullscreen, setIsFullscreen] = useState(() => {
    return Boolean(
      typeof document !== 'undefined' &&
        (document.fullscreenElement || (document as any).webkitFullscreenElement),
    );
  });

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(
        Boolean(document.fullscreenElement || (document as any).webkitFullscreenElement),
      );
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && !(document as any).webkitFullscreenElement) {
        const root = document.documentElement as any;
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        } else if (root.msRequestFullscreen) {
          await root.msRequestFullscreen();
        }
      } else {
        const doc = document as any;
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        } else if (doc.msExitFullscreen) {
          await doc.msExitFullscreen();
        }
      }
    } catch {
      // Fullscreen not allowed or not supported in this environment
    }
  }, []);

  return (
    <div className="screen dash">
      <div className="dash__hero">
        <h1 className="logo">
          Wack
          <span>Something</span>
        </h1>
        <MoleAvatar uri={moleUri} />
        <span className={moleKind === 'custom' ? 'badge' : 'badge badge--amber'}>
          {moleKind === 'custom' ? 'Your photo' : 'Original mole'}
        </span>
      </div>

      <div className="panel" style={{ textAlign: 'center' }}>
        <div className="stat__label">Best score</div>
        <div className="stat__value">{bestScore}</div>
      </div>

      <div className="menu">
        <Button hero block onClick={onPlay}>
          Play
        </Button>
        <Button variant="secondary" block onClick={onCustomize}>
          Customize mole
        </Button>
        <Button variant="secondary" block onClick={toggleFullscreen} aria-label="Toggle Full Screen">
          {isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
        </Button>
        <Button variant="ghost" block onClick={onSettings}>
          Settings
        </Button>
      </div>

      <p className="note" style={{ textAlign: 'center' }}>
        25 holes, 60 seconds. Tap the moles you can see.
      </p>

      <div className="dev-tag">
        Developed by <span className="dev-tag__brand">PRAKALP STUDIOS</span>
      </div>
    </div>
  );
}
