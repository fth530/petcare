import React from 'react';
import { Platform, Switch, SwitchProps } from 'react-native';
import { useTheme } from '../context/ThemeContext';

/** The browser version paints its own thumb colour when on; keep it white like on phones. */
const webThumb = Platform.OS === 'web' ? ({ activeThumbColor: '#FFFFFF' } as object) : undefined;

export const AppSwitch: React.FC<SwitchProps> = React.memo((props) => {
  const { colors } = useTheme();
  return (
    <Switch
      trackColor={{ true: colors.teal[500], false: colors.neutral[300] }}
      thumbColor="#FFFFFF"
      ios_backgroundColor={colors.neutral[300]}
      {...webThumb}
      {...props}
    />
  );
});
AppSwitch.displayName = 'AppSwitch';
