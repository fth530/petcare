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

    expect(getByText('Chocolate and cocoa')).toBeTruthy();
    expect(getByText('Carrots')).toBeTruthy();

    fireEvent.changeText(getByLabelText('Search food or plant...'), 'raisin');
    expect(getByText('Grapes and raisins')).toBeTruthy();
    expect(queryByText('Carrots')).toBeNull();
  });

  it('filters by safety level', () => {
    const { getByText, queryByText } = render(
      <ToxicGuideScreen navigation={mockNav} route={mockRoute} />
    );

    fireEvent.press(getByText('Safe'));
    expect(getByText('Carrots')).toBeTruthy();
    expect(queryByText('Chocolate and cocoa')).toBeNull();
  });
});
