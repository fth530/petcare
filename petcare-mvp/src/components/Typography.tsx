import React from 'react';
import { Text, TextProps } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { withAppFont } from '../theme/fonts';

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
  const { language } = useTranslation();
  const base =
    variant === 'heading'
      ? { color: colors.text, fontSize: 18, fontWeight: '600' as const }
      : variant === 'caption'
      ? { color: colors.subtext, fontSize: 14 }
      : { color: colors.neutral[700], fontSize: 15 };

  return (
    <Text style={withAppFont([base, bold && { fontWeight: '700' }, style], language)} {...props}>
      {children}
    </Text>
  );
});

Typography.displayName = 'Typography';
