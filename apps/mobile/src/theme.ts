import { createContext, useContext } from 'react';

export type ThemeMode = 'light' | 'dark' | 'auto';

export interface AppTheme {
  /** Main brand colour: pepper red for buttons and active items. */
  accent: string;
  accent2: string;
  /** Second brand colour: yellow for highlights and chips. */
  yellow: string;
  yellow2: string;
  onYellow: string;
  pepper: string;
  pepper2: string;
  ink: string;
  ink2: string;
  ink3: string;
  mint: string;
  danger: string;
  bg: string;
  glass: string;
  glassStrong: string;
  border: string;
  shadow: string;
  /** Background for profile rows, inputs, tabs and other small surfaces. */
  surface: string;
  surfaceOn: string;
  inputBg: string;
  inputBorder: string;
  tabOnBg: string;
  onAccent: string;
  statusBar: 'light' | 'dark';
  radius: number;
  radiusSm: number;
  pill: number;
}

const base = { accent: '#d7263d', accent2: '#ef4356', yellow: '#f4a732', yellow2: '#ffc15a', onYellow: '#2a211b', pepper: '#d7263d', pepper2: '#ef4356', radius: 26, radiusSm: 16, pill: 999 };

/** Warm cream glass — the original light look. */
export const lightTheme: AppTheme = {
  ...base,
  ink: '#2a211b',
  ink2: '#5b4c42',
  ink3: '#8a7a6f',
  mint: '#17a38a',
  danger: '#e11d48',
  bg: '#fdf3e6',
  glass: 'rgba(255,255,255,0.62)',
  glassStrong: 'rgba(255,255,255,0.86)',
  border: 'rgba(255,255,255,0.82)',
  shadow: '#50301a',
  surface: 'rgba(255,255,255,0.55)',
  surfaceOn: '#fff',
  inputBg: 'rgba(255,255,255,0.86)',
  inputBorder: 'rgba(120,90,70,0.15)',
  tabOnBg: 'rgba(244,167,50,0.20)',
  onAccent: '#ffffff',
  statusBar: 'dark',
};

/** Deep charcoal glass with pepper red and yellow accents — the dark look. */
export const darkTheme: AppTheme = {
  ...base,
  accent: '#ef4356',
  accent2: '#ff6b7a',
  yellow: '#f4a732',
  yellow2: '#ffc15a',
  onYellow: '#2a211b',
  pepper: '#ef4356',
  pepper2: '#ff6b7a',
  ink: '#f5ede4',
  ink2: '#d3c5b8',
  ink3: '#9d8c7f',
  mint: '#2bbfa4',
  danger: '#fb7185',
  bg: '#171312',
  glass: 'rgba(32,26,24,0.62)',
  glassStrong: 'rgba(30,24,22,0.84)',
  border: 'rgba(255,255,255,0.10)',
  shadow: '#000000',
  surface: 'rgba(255,255,255,0.07)',
  surfaceOn: 'rgba(244,167,50,0.16)',
  inputBg: 'rgba(255,255,255,0.07)',
  inputBorder: 'rgba(255,255,255,0.12)',
  tabOnBg: 'rgba(244,167,50,0.24)',
  onAccent: '#ffffff',
  statusBar: 'light',
};

/** Static light theme kept for any module that does not use the hook yet. */
export const theme = lightTheme;

export interface ThemeContextValue {
  theme: AppTheme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: lightTheme,
  mode: 'light',
  setMode: () => {},
});

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
