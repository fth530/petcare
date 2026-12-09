import React from 'react';
import { Text, TextProps } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface TypographyProps extends TextProps {
  variant?: 'heading' | 'body' | 'caption';
  bold?: boolean;
}

export const Typography: React.FC<TypographyProps> = React.memo(({
  variant = 'body',
  bold,
  style,
  children,
  ...props
}) => {
  const { colors } = useTheme();
  const baseColor =
    variant === 'heading'
      ? colors.text
      : variant === 'caption'
      ? colors.subtext
      : colors.neutral[700];

  return (
    <Text
      style={[
        { fontFamily: 'System', color: baseColor },
        bold && { fontWeight: 'bold' },
        style,
      ]}
      {...props}
    >
      {children}
    </Text>
  );
});

Typography.displayName = 'Typography';
