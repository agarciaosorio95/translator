import { useColorScheme } from 'react-native';

export const SUN = '#F3B52F';
export const SUN_INK = '#1A1412';
export const RIVER = '#12355B';
export const RIVER_INK = '#F4F1EA';
export const BAR = '#0C1117';

export function usePalette() {
  const dark = useColorScheme() === 'dark';
  return dark
    ? { bg: '#121417', card: '#1C1F24', line: '#2C3038', ink: '#F1ECE4', mute: '#A8A196', red: '#E8573E', dark }
    : { bg: '#FFFFFF', card: '#F6F3EE', line: '#E6E0D6', ink: '#1A1412', mute: '#6B625A', red: '#C7321D', dark };
}
export type Palette = ReturnType<typeof usePalette>;
