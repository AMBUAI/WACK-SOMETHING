import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardScreen } from './screens/DashboardScreen';
import { GameScreen } from './screens/GameScreen';
import { CustomizeScreen } from './screens/CustomizeScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { GameOverScreen } from './screens/GameOverScreen';
import { CropDialog } from './components/CropDialog';
import { Toast, type ToastState } from './components/Toast';
import {
  DEFAULT_SELECTION,
  loadMoleSelection,
  loadBestScore,
  loadSettings,
  resetCustomMole,
  saveBestScore,
  saveCustomMole,
  saveSettings as persistSettings,
  type MoleKind,
  type MoleSelection,
  type Settings,
  DEFAULT_SETTINGS,
} from './state/store';
import { audio } from './audio/GameAudio';
import { haptic, vibrationSupported } from './native/haptics';
import { PhotoError, pickPhotoFromDevice } from './native/photo';

type Screen = 'dashboard' | 'game' | 'gameover' | 'customize' | 'settings';

export default function App() {
  const [screen, setScreen] = useState<Screen>('dashboard');
  const [selection, setSelection] = useState<MoleSelection>(DEFAULT_SELECTION);
  const [bestScore, setBestScore] = useState(0);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [roundKey, setRoundKey] = useState(0);
  const [lastScore, setLastScore] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [ready, setReady] = useState(false);

  const toastId = useRef(0);
  const bestRef = useRef(0);

  const showToast = useCallback((message: string, variant: 'ok' | 'error' = 'ok') => {
    toastId.current += 1;
    setToast({ id: toastId.current, message, variant });
  }, []);

  // ---- load persisted state once -----------------------------------------
  useEffect(() => {
    let alive = true;
    Promise.all([loadMoleSelection(), loadBestScore(), loadSettings()])
      .then(([mole, best, stored]) => {
        if (!alive) return;
        setSelection(mole);
        setBestScore(best);
        bestRef.current = best;
        setSettings(stored);
      })
      .catch(() => {
        if (!alive) return;
        // Storage unavailable: the built-in mole still works.
        setSelection({ ...DEFAULT_SELECTION });
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    audio.setEnabled(settings.sound);
  }, [settings.sound]);

  const moleUri = selection.uri;
  const moleKind: MoleKind = selection.kind;

  // ---- round flow ---------------------------------------------------------
  const startRound = useCallback(() => {
    audio.unlock();
    audio.play('ui');
    setRoundKey((key) => key + 1);
    setScreen('game');
  }, []);

  const handleRoundEnd = useCallback(
    async (score: number) => {
      setLastScore(score);
      const previousBest = bestRef.current;
      setIsNewRecord(score > previousBest && score > 0);
      // Play again / dashboard stay responsive; the save finishes in the background.
      const stored = await saveBestScore(score);
      bestRef.current = stored;
      setBestScore(stored);
      setScreen('gameover');
    },
    [],
  );

  const goDashboard = useCallback(() => {
    audio.play('ui');
    setScreen('dashboard');
  }, []);

  // ---- customization ------------------------------------------------------
  const changePhoto = useCallback(async () => {
    if (busyPhoto) return;
    setBusyPhoto(true);
    try {
      const picked = await pickPhotoFromDevice();
      if (picked) {
        setPendingPhoto(picked);
      } else {
        showToast('No photo selected.');
      }
    } catch (error) {
      showToast(
        error instanceof PhotoError ? error.message : 'The photo picker could not be opened.',
        'error',
      );
    } finally {
      setBusyPhoto(false);
    }
  }, [busyPhoto, showToast]);

  const confirmCrop = useCallback(
    async (cropped: string) => {
      setPendingPhoto(null);
      const saved = await saveCustomMole(cropped);
      if (!saved) {
        showToast('That photo could not be saved on this device.', 'error');
        return;
      }
      setSelection(saved);
      showToast('Your photo is now the mole!');
    },
    [showToast],
  );

  const requestReset = useCallback(() => {
    if (moleKind === 'default') {
      showToast('Already using the original mole.');
      return;
    }
    setConfirmReset(true);
  }, [moleKind, showToast]);

  const doReset = useCallback(async () => {
    setConfirmReset(false);
    const restored = await resetCustomMole();
    setSelection(restored);
    showToast('Original mole restored.');
  }, [showToast]);

  const updateSettings = useCallback(
    (next: Settings) => {
      setSettings(next);
      void persistSettings(next);
      audio.setEnabled(next.sound);
      if (next.vibration) void haptic('ui', true);
      audio.play('ui');
    },
    [],
  );

  const vibrationAvailable = useMemo(() => vibrationSupported(), []);

  if (!ready) {
    return (
      <main className="app">
        <div className="screen" style={{ justifyContent: 'center', alignItems: 'center' }}>
          <h1 className="logo">
            Wack
            <span>Something</span>
          </h1>
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      {screen === 'dashboard' ? (
        <DashboardScreen
          moleUri={moleUri}
          moleKind={moleKind}
          bestScore={bestScore}
          onPlay={startRound}
          onCustomize={() => {
            audio.unlock();
            audio.play('ui');
            setScreen('customize');
          }}
          onSettings={() => {
            audio.unlock();
            audio.play('ui');
            setScreen('settings');
          }}
        />
      ) : null}

      {screen === 'game' ? (
        <GameScreen
          key={roundKey}
          moleUri={moleUri}
          bestScore={bestScore}
          settings={settings}
          onRoundEnd={handleRoundEnd}
        />
      ) : null}

      {screen === 'gameover' ? (
        <GameOverScreen
          score={lastScore}
          bestScore={bestScore}
          isNewRecord={isNewRecord}
          moleUri={moleUri}
          onPlayAgain={startRound}
          onDashboard={goDashboard}
        />
      ) : null}

      {screen === 'customize' ? (
        <CustomizeScreen
          moleUri={moleUri}
          moleKind={moleKind}
          busy={busyPhoto}
          confirmReset={confirmReset}
          onBack={goDashboard}
          onChangePhoto={changePhoto}
          onRequestReset={requestReset}
          onCancelReset={() => setConfirmReset(false)}
          onConfirmReset={doReset}
        />
      ) : null}

      {screen === 'settings' ? (
        <SettingsScreen
          settings={settings}
          vibrationAvailable={vibrationAvailable}
          onChange={updateSettings}
          onBack={goDashboard}
        />
      ) : null}

      {pendingPhoto ? (
        <CropDialog
          photo={pendingPhoto}
          onCancel={() => {
            setPendingPhoto(null);
            showToast('No photo selected.');
          }}
          onConfirm={confirmCrop}
        />
      ) : null}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </main>
  );
}
