import { Platform, useColorScheme } from 'react-native';

const light = {
  bg: '#FFFFFF',
  sunken: '#F1F3F5',
  line: '#DCE0E5',
  ink: '#16191D',
  dim: '#5A636E',
  accent: '#A3262E',
  onAccent: '#FFFFFF',
};
const dark: typeof light = {
  bg: '#121417',
  sunken: '#1D2126',
  line: '#31373E',
  ink: '#ECEEF0',
  dim: '#A0A9B3',
  accent: '#F08A8A',
  onAccent: '#2A0A0C',
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

/** Las palabras van en serifa; la interfaz, en la fuente del sistema. */
export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Noto Serif", serif' });
