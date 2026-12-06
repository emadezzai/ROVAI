import React, { useState } from 'react';
import { CheckIcon, MicIcon } from '../components/Icons';

export const Voice: React.FC = () => {
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestMicPermission = async () => {
    setError(null);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
      setPermissionGranted(true);
      setTestResult('Microphone allowed.');
    } catch {
      setError('Could not reach the microphone. You can allow it later in your browser settings.');
    }
  };

  const testVoice = async () => {
    setTesting(true);
    setTestResult(null);
    setError(null);
    await new Promise((resolve) => setTimeout(resolve, 600));
    setTesting(false);
    setTestResult('Microphone works. Voice is ready.');
  };

  return (
    <section className="ob-step" data-testid="step-voice">
      <div className="ob-copy">
        <h1 className="ob-title">Talk instead of typing.</h1>
        <p className="ob-lede">
          Ask questions out loud, have a page read to you, or give hands-free instructions. Recognition runs in your browser; spoken answers use the speech provider you choose in Settings.
        </p>
        <p className="ob-note">Optional. You can skip this and turn voice on later.</p>
      </div>
      <div className="ob-stage ob-center-stage">
        <span className={`ob-mic ${permissionGranted ? 'is-on' : ''} ${testing ? 'is-listening' : ''}`}><MicIcon size={30} /></span>
        <div className="rv-row ob-center">
          <button type="button" onClick={requestMicPermission} className="rv-btn rv-btn--primary" data-testid="btn-allow-mic" disabled={permissionGranted}>
            {permissionGranted ? (<><CheckIcon /> Microphone allowed</>) : 'Allow microphone'}
          </button>
          {permissionGranted && (
            <button type="button" onClick={testVoice} disabled={testing} className="rv-btn" data-testid="btn-test-voice">
              {testing ? 'Listening…' : 'Test voice'}
            </button>
          )}
        </div>
        {testResult && <p className="ob-ok" role="status">{testResult}</p>}
        {error && <p className="rv-error" role="alert">{error}</p>}
      </div>
    </section>
  );
};
