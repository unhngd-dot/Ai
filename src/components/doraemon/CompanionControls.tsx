import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { CatMood } from "../CatMascot";

interface CompanionControlsState {
  mood: CatMood | null;
  paused: boolean;
  setMood: (mood: CatMood | null) => void;
  setPaused: (paused: boolean) => void;
}
const Context = createContext<CompanionControlsState>({
  mood: null, paused: false, setMood: () => {}, setPaused: () => {},
});

export function CompanionControlsProvider({ children }: { children: ReactNode }) {
  const [mood, setMood] = useState<CatMood | null>(null);
  const [paused, setPaused] = useState(false);
  const value = useMemo(() => ({ mood, paused, setMood, setPaused }), [mood, paused]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useCompanionControls = () => useContext(Context);
