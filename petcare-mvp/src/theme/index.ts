// Palette from the Figma redesign ("PetCare — Yeni Tasarım"): warm coral brand, teal and violet
// for health and secondary accents, cream canvas with warm neutrals.
export const lightColors = {
  primary: { 900: '#A8401F', 700: '#D9542B', 500: '#F2683C', 100: '#FDE7DE' },
  accent: { 500: '#0E9F8E', 300: '#5FD3C4' },
  teal: { 500: '#0E9F8E', 100: '#D5F3EF' },
  violet: { 500: '#7C5CFA', 100: '#ECE7FF' },
  neutral: {
    900: '#1F1A17', 700: '#3F3833', 500: '#6E655E',
    300: '#CFC6BC', 200: '#ECE5DC', 100: '#F3EEE7',
    50: '#FAF7F2', white: '#FFFFFF',
  },
  success: '#22A06B',
  warning: '#E8930C',
  error: '#E5484D',
  background: '#FAF7F2',
  card: '#FFFFFF',
  border: '#ECE5DC',
  text: '#1F1A17',
  subtext: '#6E655E',
};

export const darkColors = {
  primary: { 900: '#FFC2AC', 700: '#FF9873', 500: '#FF7A4D', 100: '#3B241B' },
  accent: { 500: '#2DD4BF', 300: '#5EEAD4' },
  teal: { 500: '#2DD4BF', 100: '#16332F' },
  violet: { 500: '#A78BFA', 100: '#2A2440' },
  neutral: {
    900: '#F5F1EC', 700: '#E2DBD3', 500: '#A89F97',
    300: '#4E4640', 200: '#3A332D', 100: '#2A2521',
    50: '#14110F', white: '#1F1B18',
  },
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#F87171',
  background: '#14110F',
  card: '#1F1B18',
  border: '#3A332D',
  text: '#F5F1EC',
  subtext: '#A89F97',
};

/** Gradient used for hero cards (home summary, pet profile header). */
export const heroGradient = {
  light: ['#F2683C', '#F99A4F'] as const,
  dark: ['#4A2A1D', '#2E1D16'] as const,
};

export type AppColors = typeof lightColors;

// Default export for backward compatibility (screens not yet on theme context use this)
export const colors = lightColors;

export const typography = {
  heading: { fontFamily: 'System', color: lightColors.neutral[900] },
  body: { fontFamily: 'System', color: lightColors.neutral[700] },
  caption: { fontFamily: 'System', color: lightColors.neutral[500] },
};

export const styling = {
  borderRadius: 16,
  radius: { sm: 10, md: 16, lg: 22, full: 999 },
  spacing: { 4: 4, 8: 8, 12: 12, 16: 16, 24: 24, 32: 32, 48: 48, 64: 64 },
  shadow: {
    shadowColor: '#5C381F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 3,
  },
  shadowDark: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
};
