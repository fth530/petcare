import React, { useCallback, useRef, useState } from 'react';
import { AiConsentModal } from '../components/AiConsentModal';
import { AI_CONSENT_VERSION, useSettingsStore } from '../store/settingsStore';

/**
 * Runs an AI action only after the person has agreed to the data notice. The first time, it shows
 * the notice; "Allow" saves the permission and runs the action, "Not now" runs nothing.
 * Render `modal` somewhere in the screen.
 */
export function useAiConsent(): { withConsent: (action: () => void) => void; modal: React.ReactElement; consented: boolean } {
  const consented = useSettingsStore((s) => s.aiConsent?.version === AI_CONSENT_VERSION);
  const setAiConsent = useSettingsStore((s) => s.setAiConsent);
  const pending = useRef<(() => void) | null>(null);
  const [visible, setVisible] = useState(false);

  const withConsent = useCallback((action: () => void) => {
    if (consented) { action(); return; }
    pending.current = action;
    setVisible(true);
  }, [consented]);

  const onAllow = useCallback(() => {
    setAiConsent({ version: AI_CONSENT_VERSION, at: new Date().toISOString() });
    setVisible(false);
    const action = pending.current;
    pending.current = null;
    action?.();
  }, [setAiConsent]);

  const onDecline = useCallback(() => {
    pending.current = null;
    setVisible(false);
  }, []);

  return { withConsent, modal: <AiConsentModal visible={visible} onAllow={onAllow} onDecline={onDecline} />, consented };
}
