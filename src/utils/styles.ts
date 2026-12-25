import type { BackgroundTemplate, CardColorTag, Gender, ThemeMode } from '../types/family';

export interface ColorTagConfig {
  id: CardColorTag;
  label: string;
  swatch: string;
  accentBar: string;
  avatarBg: string;
  avatarText: string;
  ring: string;
  minimapColor: string;
}

export const COLOR_TAGS: Record<CardColorTag, ColorTagConfig> = {
  default: {
    id: 'default',
    label: 'Neutralny',
    swatch: '#94a3b8',
    accentBar: 'bg-slate-400 dark:bg-slate-500',
    avatarBg: 'bg-slate-100 dark:bg-slate-800',
    avatarText: 'text-slate-700 dark:text-slate-200',
    ring: 'ring-slate-300 dark:ring-slate-600',
    minimapColor: '#94a3b8',
  },
  emerald: {
    id: 'emerald',
    label: 'Szmaragdowy',
    swatch: '#10b981',
    accentBar: 'bg-emerald-500',
    avatarBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    avatarText: 'text-emerald-800 dark:text-emerald-300',
    ring: 'ring-emerald-300 dark:ring-emerald-700',
    minimapColor: '#10b981',
  },
  sky: {
    id: 'sky',
    label: 'Błękitny',
    swatch: '#0ea5e9',
    accentBar: 'bg-sky-500',
    avatarBg: 'bg-sky-100 dark:bg-sky-950/70',
    avatarText: 'text-sky-800 dark:text-sky-300',
    ring: 'ring-sky-300 dark:ring-sky-700',
    minimapColor: '#0ea5e9',
  },
  rose: {
    id: 'rose',
    label: 'Różany',
    swatch: '#f43f5e',
    accentBar: 'bg-rose-500',
    avatarBg: 'bg-rose-100 dark:bg-rose-950/70',
    avatarText: 'text-rose-800 dark:text-rose-300',
    ring: 'ring-rose-300 dark:ring-rose-700',
    minimapColor: '#f43f5e',
  },
  amber: {
    id: 'amber',
    label: 'Bursztynowy',
    swatch: '#f59e0b',
    accentBar: 'bg-amber-500',
    avatarBg: 'bg-amber-100 dark:bg-amber-950/70',
    avatarText: 'text-amber-800 dark:text-amber-300',
    ring: 'ring-amber-300 dark:ring-amber-700',
    minimapColor: '#f59e0b',
  },
  violet: {
    id: 'violet',
    label: 'Fioletowy',
    swatch: '#8b5cf6',
    accentBar: 'bg-violet-500',
    avatarBg: 'bg-violet-100 dark:bg-violet-950/70',
    avatarText: 'text-violet-800 dark:text-violet-300',
    ring: 'ring-violet-300 dark:ring-violet-700',
    minimapColor: '#8b5cf6',
  },
  teal: {
    id: 'teal',
    label: 'Morski',
    swatch: '#14b8a6',
    accentBar: 'bg-teal-500',
    avatarBg: 'bg-teal-100 dark:bg-teal-950/70',
    avatarText: 'text-teal-800 dark:text-teal-300',
    ring: 'ring-teal-300 dark:ring-teal-700',
    minimapColor: '#14b8a6',
  },
  slate: {
    id: 'slate',
    label: 'Grafitowy',
    swatch: '#475569',
    accentBar: 'bg-slate-600 dark:bg-slate-400',
    avatarBg: 'bg-slate-200 dark:bg-slate-700',
    avatarText: 'text-slate-800 dark:text-slate-100',
    ring: 'ring-slate-400 dark:ring-slate-500',
    minimapColor: '#475569',
  },
};

export const COLOR_TAG_LIST: ColorTagConfig[] = Object.values(COLOR_TAGS);

export const GENDER_LABELS: Record<Gender, string> = {
  female: 'Kobieta',
  male: 'Mężczyzna',
  other: 'Inna',
  unspecified: 'Nie określono',
};

export const EDGE_COLOR_PRESETS = [
  { label: 'Ciemny brąz', value: '#4a3728' },
  { label: 'Sepia', value: '#6b4f3a' },
  { label: 'Butelkowa zieleń', value: '#1f3a2e' },
  { label: 'Leśna zieleń', value: '#2d4c3b' },
  { label: 'Grafitowy', value: '#475569' },
  { label: 'Łupkowy', value: '#64748b' },
];

export interface BackgroundTemplateOption {
  id: BackgroundTemplate;
  name: string;
  description: string;
  lightBg: string;
  darkBg: string;
  dotLight: string;
  dotDark: string;
}

export const BACKGROUND_TEMPLATES: BackgroundTemplateOption[] = [
  {
    id: 'minimal',
    name: 'Minimalistyczny',
    description: 'Gładkie tło i delikatna siatka kropek',
    lightBg: '#faf8f5',
    darkBg: '#0c1112',
    dotLight: '#d8d2c7',
    dotDark: '#1f2928',
  },
  {
    id: 'botanical',
    name: 'Botaniczny',
    description: 'Cienkoliniowe gałązki i liście w narożnikach',
    lightBg: '#faf8f5',
    darkBg: '#0b120f',
    dotLight: '#dcd6cb',
    dotDark: '#1c2a24',
  },
  {
    id: 'forest',
    name: 'Leśny / Drzewo Życia',
    description: 'Dynamiczna sylwetka drzewa dopasowana do kart',
    lightBg: '#f8f6f1',
    darkBg: '#0a120f',
    dotLight: '#dad4c8',
    dotDark: '#1b2822',
  },
  {
    id: 'parchment',
    name: 'Pergamin / Ramka',
    description: 'Klasyczna ramka SVG z ornamentem narożnym',
    lightBg: '#f6f2e9',
    darkBg: '#12100e',
    dotLight: '#dcd5c7',
    dotDark: '#26211c',
  },
];

export function getBackgroundTemplateMeta(id: BackgroundTemplate): BackgroundTemplateOption {
  return BACKGROUND_TEMPLATES.find((t) => t.id === id) ?? BACKGROUND_TEMPLATES[0];
}

export function getCanvasBackgroundColor(
  template: BackgroundTemplate,
  theme: ThemeMode
): string {
  const meta = getBackgroundTemplateMeta(template);
  return theme === 'dark' ? meta.darkBg : meta.lightBg;
}

/**
 * Ensures very dark brown / bottle-green edge colors stay crisp and legible in dark mode.
 */
export function resolveEdgeStrokeColor(edgeColor: string, theme: ThemeMode): string {
  if (theme !== 'dark') return edgeColor;
  const lower = edgeColor.toLowerCase();
  if (lower === '#4a3728') return '#b99f89';
  if (lower === '#6b4f3a') return '#c8ae98';
  if (lower === '#1f3a2e') return '#7fb096';
  if (lower === '#2d4c3b') return '#8ec0a5';
  if (lower === '#475569') return '#94a3b8';
  return edgeColor;
}
