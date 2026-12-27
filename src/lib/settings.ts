import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { ANY } from './languages';
import type { WordRef } from './types';

type Settings = { ready: boolean; lang: string; favorites: string[]; recents: WordRef[] };

const KEY = 'settings';
let state: Settings = { ready: false, lang: ANY, favorites: ['Spanish', 'Latin', 'English'], recents: [] };
const listeners = new Set<() => void>();

function set(patch: Partial<Settings>, save = true) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (save) AsyncStorage.setItem(KEY, JSON.stringify({ ...state, ready: undefined })).catch(() => {});
}

AsyncStorage.getItem(KEY)
  .then((raw) => set({ ...(raw ? JSON.parse(raw) : {}), ready: true }, false))
  .catch(() => set({ ready: true }, false));

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useSettings = () => useSyncExternalStore(subscribe, () => state, () => state);

export const setLang = (lang: string) => set({ lang });

export const toggleFavorite = (lang: string) =>
  set({
    favorites: state.favorites.includes(lang)
      ? state.favorites.filter((l) => l !== lang)
      : [...state.favorites, lang],
  });

export const addRecent = (ref: WordRef) =>
  set({ recents: [ref, ...state.recents.filter((r) => r.word !== ref.word || r.lang !== ref.lang)].slice(0, 30) });

export const clearRecents = () => set({ recents: [] });
