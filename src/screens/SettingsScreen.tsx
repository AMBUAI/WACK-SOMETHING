import { Toggle } from '../components/Toggle';
import { ROUND_SECONDS } from '../game/engine';
import type { Settings } from '../state/store';

interface SettingsScreenProps {
  settings: Settings;
  vibrationAvailable: boolean;
  onChange: (next: Settings) => void;
  onBack: () => void;
}

export function SettingsScreen({
  settings,
  vibrationAvailable,
  onChange,
  onBack,
}: SettingsScreenProps) {
  return (
    <div className="screen">
      <div className="topbar">
        <button type="button" className="btn btn--ghost btn--sm" onClick={onBack} aria-label="Back to dashboard">
          Back
        </button>
        <h2 className="screen__title">Settings</h2>
        <span style={{ width: 62 }} />
      </div>

      <div className="panel">
        <div className="row">
          <div>
            <div className="row__title">Sound</div>
            <div className="row__hint">Tap blips and round jingles.</div>
          </div>
          <Toggle
            label="Sound"
            checked={settings.sound}
            onChange={(sound) => onChange({ ...settings, sound })}
          />
        </div>

        <div className="row">
          <div>
            <div className="row__title">Vibration</div>
            <div className="row__hint">
              {vibrationAvailable ? 'Haptic feedback on every wack.' : 'Not supported on this device.'}
            </div>
          </div>
          <Toggle
            label="Vibration"
            checked={settings.vibration && vibrationAvailable}
            disabled={!vibrationAvailable}
            onChange={(vibration) => onChange({ ...settings, vibration })}
          />
        </div>

        <div className="row">
          <div>
            <div className="row__title">Round length</div>
            <div className="row__hint">Fixed arcade round.</div>
          </div>
          <span className="badge badge--amber">{ROUND_SECONDS} seconds</span>
        </div>

        <div className="row">
          <div>
            <div className="row__title">Developer</div>
            <div className="row__hint">PRAKALP STUDIOS</div>
          </div>
          <span className="badge badge--amber">Studio</span>
        </div>
      </div>

      <p className="note">
        Moles speed up as your score grows, and more of them pop up at once. Only your mole image,
        these toggles and your best score are saved on the device.
      </p>

      <div className="dev-tag" style={{ marginTop: 12 }}>
        Developed by <span className="dev-tag__brand">PRAKALP STUDIOS</span>
      </div>

      <div className="spacer" />
    </div>
  );
}
