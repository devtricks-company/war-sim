import { create } from "zustand";

/** Interface state only. Battle state lives in the simulation and arrives as belief (step 3). */
interface UiState {
  leftOpen: boolean;
  rightOpen: boolean;
  toggleLeft(): void;
  toggleRight(): void;
}

export const useUi = create<UiState>()((set) => ({
  leftOpen: true,
  rightOpen: true,
  toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),
}));
