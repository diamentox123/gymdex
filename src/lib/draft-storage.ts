/**
 * Magazyn szkicu trwającego treningu (natywnie: AsyncStorage). Szkic przetrwa
 * zamknięcie aplikacji przez system; wariant web: `draft-storage.web.ts`.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

export const draftStorage: StateStorage = AsyncStorage;
