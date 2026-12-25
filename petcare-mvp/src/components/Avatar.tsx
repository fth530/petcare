import React, { useState, useRef, useEffect } from 'react';
import { View, Animated, StyleSheet, ViewStyle } from 'react-native';
import { PetPortrait } from './PetArt';
import { usePetTone } from '../hooks/usePetTone';
import type { Pet } from '../types/PetCare';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface AvatarProps {
  uri?: string;
  size?: number;
  style?: ViewStyle;
  testID?: string;
  /** Without a photo, the pet's drawn portrait is shown on its own colour. */
  pet?: Pick<Pet, 'type' | 'name' | 'breed'> & { id?: string };
}

export const Avatar: React.FC<AvatarProps> = React.memo(({ uri, size = 64, style, testID, pet }) => {
  const { colors } = useTheme();
  const tone = usePetTone(pet?.id);
  const [error, setError] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setError(false);
  }, [uri]);

  useEffect(() => {
    if (uri && !error) {
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    }
  }, [uri, error, opacity]);

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        { backgroundColor: pet ? tone.bg : colors.neutral[200], width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    >
      {uri && !error ? (
        <Animated.Image
          testID={testID ? `${testID}-image` : undefined}
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: size / 2, opacity }}
          onError={() => {
            console.warn('[Avatar] Failed to load image URI:', uri);
            setError(true);
          }}
        />
      ) : pet ? (
        <View style={{ marginTop: size * 0.12 }}>
          <PetPortrait pet={pet} size={size * 0.94} />
        </View>
      ) : (
        <Ionicons name="paw" size={size * 0.5} color={colors.neutral[500]} />
      )}
    </View>
  );
});

Avatar.displayName = 'Avatar';

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
