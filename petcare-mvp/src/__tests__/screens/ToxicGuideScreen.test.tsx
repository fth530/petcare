import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ToxicGuideScreen } from '../../screens/ToxicGuideScreen';

const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as unknown as React.ComponentProps<typeof ToxicGuideScreen>['navigation'];
const mockRoute = { key: 'ToxicGuide', name: 'ToxicGuide', params: {} } as unknown as React.ComponentProps<typeof ToxicGuideScreen>['route'];

describe('ToxicGuideScreen', () => {
  it('renders toxic and safe foods and supports searching', () => {
    const { getByText, getByLabelText, queryByText } = render(
      <ToxicGuideScreen navigation={mockNav} route={mockRoute} />
    );

    expect(getByText('Chocolate / Cocoa')).toBeTruthy();
    expect(getByText('Carrots')).toBeTruthy();

    fireEvent.changeText(getByLabelText('Search toxic foods and plants'), 'üzüm');
    expect(getByText('Grapes & Raisins')).toBeTruthy();
    expect(queryByText('Carrots')).toBeNull();
  });

  it('filters by safety level', () => {
    const { getByText, queryByText } = render(
      <ToxicGuideScreen navigation={mockNav} route={mockRoute} />
    );

    fireEvent.press(getByText('Safe'));
    expect(getByText('Carrots')).toBeTruthy();
    expect(queryByText('Chocolate / Cocoa')).toBeNull();
  });
});
