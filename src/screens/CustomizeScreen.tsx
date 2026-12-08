import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DEFAULT_MOLE_URI } from '../game/defaultMole';
import type { MoleKind } from '../state/store';

interface CustomizeScreenProps {
  moleUri: string;
  moleKind: MoleKind;
  busy: boolean;
  confirmReset: boolean;
  onBack: () => void;
  onChangePhoto: () => void;
  onRequestReset: () => void;
  onCancelReset: () => void;
  onConfirmReset: () => void;
}

export function CustomizeScreen({
  moleUri,
  moleKind,
  busy,
  confirmReset,
  onBack,
  onChangePhoto,
  onRequestReset,
  onCancelReset,
  onConfirmReset,
}: CustomizeScreenProps) {
  return (
    <div className="screen">
      <div className="topbar">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBack} aria-label="Back to dashboard">
          Back
        </button>
        <h2 className="screen__title">Customize mole</h2>
        <span style={{ width: 62 }} />
      </div>

      <div className="panel" style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div className="mole-preview">
            <img src={moleUri} alt="Current mole" draggable={false} />
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <span className={moleKind === 'custom' ? 'badge' : 'badge badge--amber'}>
            {moleKind === 'custom' ? 'Using your photo' : 'Using the original mole'}
          </span>
        </div>
      </div>

      <div className="panel">
        <div className="row">
          <div>
            <div className="row__title">Original mole</div>
            <div className="row__hint">Always built in and always available.</div>
          </div>
          <span className="crop-result" style={{ padding: 2 }}>
            <img src={DEFAULT_MOLE_URI} alt="Built-in mole" draggable={false} />
          </span>
        </div>
      </div>

      <div className="spacer" />

      <div className="menu">
        <Button block onClick={onChangePhoto} disabled={busy}>
          {busy ? 'Opening gallery…' : moleKind === 'custom' ? 'Change photo' : 'Choose photo'}
        </Button>
        <Button variant="danger" block onClick={onRequestReset}>
          Reset to default
        </Button>
      </div>

      <p className="note">
        Your photo is cropped and resized on this device, then stored locally. Nothing is uploaded.
      </p>

      {confirmReset ? (
        <ConfirmDialog
          title="Reset to default?"
          body="Your custom photo will be removed from the game and every mole will use the original cartoon mole again."
          confirmLabel="Reset"
          danger
          onConfirm={onConfirmReset}
          onCancel={onCancelReset}
        />
      ) : null}
    </div>
  );
}
