import React from 'react';
import { View, ViewProps, StyleSheet } from 'react-native';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';

interface CardProps extends ViewProps {
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = React.memo(({ children, style, ...props }) => {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
});

Card.displayName = 'Card';

const styles = StyleSheet.create({
  card: {
    borderRadius: styling.radius.lg,
    padding: 20,
    marginBottom: styling.spacing[16],
  },
});
