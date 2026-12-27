import { createContext, useContext } from 'react';

export type ThemeMode = 'light' | 'dark' | 'auto';

export interface AppTheme {
  accent: string;
  accent2: string;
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

const base = { accent: '#f4a732', accent2: '#ffc15a', radius: 26, radiusSm: 16, pill: 999 };

/** Warm cream glass — the original light look. */
export const lightTheme: AppTheme = {
  ...base,
  ink: '#2a211b',
  ink2: '#5b4c42',
  ink3: '#8a7a6f',
  mint: '#17a38a',
  danger: '#e11d48',
  bg: '#f4eee6',
  glass: 'rgba(255,255,255,0.62)',
  glassStrong: 'rgba(255,255,255,0.82)',
  border: 'rgba(255,255,255,0.8)',
  shadow: '#50301a',
  surface: 'rgba(255,255,255,0.55)',
  surfaceOn: '#fff',
  inputBg: 'rgba(255,255,255,0.85)',
  inputBorder: 'rgba(120,90,70,0.15)',
  tabOnBg: '#fff',
  onAccent: '#2a211b',
  statusBar: 'dark',
};

/** Deep charcoal glass with orange accents — the dark look. */
export const darkTheme: AppTheme = {
  ...base,
  accent: '#f4a732',
  accent2: '#ffc15a',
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
  tabOnBg: 'rgba(244,167,50,0.22)',
  onAccent: '#201811',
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
