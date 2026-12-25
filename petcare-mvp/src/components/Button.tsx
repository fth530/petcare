import React, { useRef } from 'react';
import { Text, StyleSheet, Pressable, PressableProps, ViewStyle, TextStyle, GestureResponderEvent, StyleProp, Animated } from 'react-native';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { withAppFont } from '../theme/fonts';
import * as Haptics from 'expo-haptics';

interface ButtonProps extends PressableProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: React.ReactNode;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const Button: React.FC<ButtonProps> = ({
  title,
  variant = 'primary',
  style,
  textStyle,
  icon,
  onPress,
  disabled,
  ...props
}) => {
  const { colors, isDark } = useTheme();
  const { language } = useTranslation();
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, { toValue: 0.97, useNativeDriver: true }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
  };

  const handlePress = (e: GestureResponderEvent) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (onPress) onPress(e);
  };

  const getBackgroundColor = () => {
    if (disabled) return colors.neutral[200];
    switch (variant) {
      case 'primary': return colors.action;
      case 'secondary': return colors.soft;
      case 'danger': return colors.error;
      default: return colors.action;
    }
  };

  const getTextColor = () => {
    if (disabled) return colors.neutral[500];
    switch (variant) {
      case 'primary': return colors.onAction;
      case 'secondary': return colors.text;
      case 'danger': return isDark ? colors.onAction : '#FFFFFF';
      default: return colors.onAction;
    }
  };

  return (
    <AnimatedPressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.button,
        { backgroundColor: getBackgroundColor() },
        { transform: [{ scale }] },
        style,
      ]}
      {...props}
    >
      {icon}
      <Text
        style={withAppFont([
          styles.text,
          icon ? styles.textWithIcon : null,
          { color: getTextColor() },
          textStyle,
        ], language)}
      >
        {title}
      </Text>
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: styling.spacing[24],
    borderRadius: styling.radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  textWithIcon: {
    marginLeft: styling.spacing[8],
  },
});
