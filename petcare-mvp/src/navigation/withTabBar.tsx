import React, { useLayoutEffect } from 'react';
import { View } from 'react-native';
import { CommonActions, StackActions, useNavigation, useNavigationState } from '@react-navigation/native';
import { BottomTabBar, TabRoute } from '../components/BottomTabBar';

/**
 * Wraps one of the four main screens so it shows the bottom tab bar. The app has one stack, so a
 * tab press resets it to Home (+ the chosen screen) rather than piling screens up. When the same
 * screen is opened deeper (stock from a pet's profile), it keeps its back button and no tab bar.
 */
export function withTabBar<P extends object>(Screen: React.ComponentType<P>, route: TabRoute): React.FC<P> {
  const Wrapped: React.FC<P> = (props) => {
    const navigation = useNavigation();
    const isTabRoot = useNavigationState((state) => {
      if (!state) return true;
      const i = state.index ?? state.routes.length - 1;
      return i === 0 || state.routes[i - 1]?.name === 'PetList';
    });

    useLayoutEffect(() => {
      if (route === 'PetList') return;
      navigation.setOptions(isTabRoot ? { headerBackVisible: false, headerLeft: () => null, gestureEnabled: false } : {});
    }, [navigation, isTabRoot]);

    const select = (target: TabRoute) => {
      if (target === route) return;
      if (target === 'PetList') {
        navigation.dispatch(StackActions.popToTop());
        return;
      }
      navigation.dispatch(CommonActions.reset({ index: 1, routes: [{ name: 'PetList' }, { name: target }] }));
    };

    if (!isTabRoot) return <Screen {...props} />;
    return (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          <Screen {...props} />
        </View>
        <BottomTabBar active={route} onSelect={select} />
      </View>
    );
  };
  Wrapped.displayName = `WithTabBar(${route})`;
  return Wrapped;
}
