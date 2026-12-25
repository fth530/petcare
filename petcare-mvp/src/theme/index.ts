// Petvia's look: an airy mint-white canvas, deep pine ink for text and main actions, coral as the
// accent, and one pastel "tone" per pet (see petTones) that colours that pet's world.
export const lightColors = {
  primary: { 900: '#8E2A0C', 700: '#B63C15', 500: '#E4572E', 100: '#FFE6DD' },
  accent: { 500: '#0B7F72', 300: '#5FD3C4' },
  teal: { 500: '#0B8478', 100: '#D3F3EC' },
  violet: { 500: '#6D4FE0', 100: '#EAE4FF' },
  neutral: {
    900: '#12302A', 700: '#2C4840', 500: '#58706A',
    300: '#B4C5BF', 200: '#DDE8E4', 100: '#E9F1EE',
    50: '#F3F8F6', white: '#FFFFFF',
  },
  success: '#16805A',
  warning: '#A96200',
  error: '#CF3440',
  background: '#F3F8F6',
  card: '#FFFFFF',
  border: '#E3ECE9',
  text: '#12302A',
  subtext: '#58706A',
  /** Main action fill, the text on it, and the quiet fill for secondary actions. */
  action: '#12302A',
  onAction: '#FFFFFF',
  soft: '#E5EFEB',
};

export const darkColors: typeof lightColors = {
  primary: { 900: '#FFD0C0', 700: '#FF9F80', 500: '#FF7F57', 100: '#43241A' },
  accent: { 500: '#4FD8C4', 300: '#7FE9DA' },
  teal: { 500: '#4FD8C4', 100: '#14403A' },
  violet: { 500: '#B5A1FF', 100: '#30285A' },
  neutral: {
    900: '#EFF8F5', 700: '#D5E4DF', 500: '#9BB2AB',
    300: '#4B645D', 200: '#2C433D', 100: '#22362F',
    50: '#0D1916', white: '#16261F',
  },
  success: '#5BDDA6',
  warning: '#FFC463',
  error: '#FF8A8F',
  background: '#0D1916',
  card: '#172822',
  border: '#263B34',
  text: '#EFF8F5',
  subtext: '#9BB2AB',
  action: '#EFF8F5',
  onAction: '#0D1916',
  soft: '#22362F',
};

export interface PetTone {
  /** Panel fill. */
  bg: string;
  /** A deeper shade of the same hue, for shapes on the panel. */
  deep: string;
  /** Text on the panel. */
  ink: string;
}

/** One pastel world per pet, handed out in the order pets were added. */
export const petTones: { light: PetTone[]; dark: PetTone[] } = {
  light: [
    { bg: '#BFE3FF', deep: '#9ED2FA', ink: '#0E2F4A' },
    { bg: '#FFDF8E', deep: '#FFCF5C', ink: '#432F00' },
    { bg: '#BDEFD3', deep: '#95E0B7', ink: '#0D3A25' },
    { bg: '#DCD0FF', deep: '#C5B3FF', ink: '#2B1C5C' },
    { bg: '#FFCDBD', deep: '#FFB39C', ink: '#4D1C0C' },
  ],
  dark: [
    { bg: '#17405E', deep: '#1F5379', ink: '#E2F2FF' },
    { bg: '#574213', deep: '#6E5419', ink: '#FFF1CC' },
    { bg: '#17493A', deep: '#1F5F4B', ink: '#DDFBEA' },
    { bg: '#3A2F6B', deep: '#4A3D87', ink: '#EFEAFF' },
    { bg: '#5F3021', deep: '#793F2C', ink: '#FFE8E0' },
  ],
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
  borderRadius: 18,
  radius: { sm: 12, md: 18, lg: 28, xl: 36, full: 999 },
  spacing: { 4: 4, 8: 8, 12: 12, 16: 16, 24: 24, 32: 32, 48: 48, 64: 64 },
  // White cards already stand out from the tinted canvas, so surfaces stay flat.
  shadow: {},
  shadowDark: {},
  /** For things that really float above the page: the tab bar and round add buttons. */
  float: {
    shadowColor: '#0B2A24',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
  },
};
