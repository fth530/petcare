import React from 'react';
import { Pressable, Text } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { useAiConsent } from '../../hooks/useAiConsent';
import { useSettingsStore, AI_CONSENT_VERSION } from '../../store/settingsStore';

function Harness({ onRun }: { onRun: () => void }) {
  const { withConsent, modal } = useAiConsent();
  return (
    <>
      <Pressable onPress={() => withConsent(onRun)}><Text>Ask AI</Text></Pressable>
      {modal}
    </>
  );
}

beforeEach(() => useSettingsStore.setState({ aiConsent: null }));

describe('AI consent', () => {
  it('asks first, runs nothing on "Not now", and runs the action once allowed', () => {
    const run = jest.fn();
    const { getByText, queryByText } = render(<Harness onRun={run} />);
    fireEvent.press(getByText('Ask AI'));
    expect(getByText("Allow AI to use your pet's details?")).toBeTruthy();
    expect(getByText(/Google may use this content to improve its products/)).toBeTruthy();
    fireEvent.press(getByText('Not now'));
    expect(run).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().aiConsent).toBeNull();

    fireEvent.press(getByText('Ask AI'));
    fireEvent.press(getByText('Allow and continue'));
    expect(run).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().aiConsent?.version).toBe(AI_CONSENT_VERSION);
    expect(queryByText("Allow AI to use your pet's details?")).toBeNull();
  });

  it('does not ask again once allowed', () => {
    useSettingsStore.setState({ aiConsent: { version: AI_CONSENT_VERSION, at: '2026-12-24T00:00:00.000Z' } });
    const run = jest.fn();
    const { getByText, queryByText } = render(<Harness onRun={run} />);
    fireEvent.press(getByText('Ask AI'));
    expect(run).toHaveBeenCalledTimes(1);
    expect(queryByText('Allow and continue')).toBeNull();
  });
});
