import { atom } from 'jotai';

// Map settings modal state
export const mapSettingsModalAtom = atom(false);

// Helper atoms for common modal operations
export const openMapSettingsModalAtom = atom(
  null,
  (get, set) => {
    set(mapSettingsModalAtom, true);
  }
);

export const closeMapSettingsModalAtom = atom(
  null,
  (get, set) => {
    set(mapSettingsModalAtom, false);
  }
);
