"use client";

import { create } from "zustand";

type SoundName = "dice" | "move" | "buy" | "rent" | "auction" | "victory" | "notify";

interface SettingsState {
  soundEnabled: boolean;
  volume: number;
  toggleSound: () => void;
  setVolume: (value: number) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  soundEnabled: true,
  volume: 0.45,
  toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
  setVolume: (volume) => set({ volume }),
}));

let audioContext: AudioContext | null = null;

const TONES: Record<SoundName, { freq: number[]; duration: number; type: OscillatorType }> = {
  dice: { freq: [520, 380], duration: 0.12, type: "triangle" },
  move: { freq: [440], duration: 0.08, type: "sine" },
  buy: { freq: [523, 659, 784], duration: 0.14, type: "triangle" },
  rent: { freq: [392, 294], duration: 0.16, type: "sine" },
  auction: { freq: [660, 880], duration: 0.1, type: "square" },
  victory: { freq: [523, 659, 784, 1046], duration: 0.22, type: "triangle" },
  notify: { freq: [700], duration: 0.07, type: "sine" },
};

/** Original synthesized cues — no external audio assets required. */
export function playSound(name: SoundName): void {
  if (typeof window === "undefined") return;
  const { soundEnabled, volume } = useSettings.getState();
  if (!soundEnabled || volume <= 0) return;
  try {
    audioContext = audioContext ?? new AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume();
    const tone = TONES[name];
    tone.freq.forEach((frequency, index) => {
      const oscillator = audioContext!.createOscillator();
      const gain = audioContext!.createGain();
      const start = audioContext!.currentTime + index * tone.duration * 0.7;
      oscillator.type = tone.type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * 0.16, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration);
      oscillator.connect(gain).connect(audioContext!.destination);
      oscillator.start(start);
      oscillator.stop(start + tone.duration + 0.02);
    });
  } catch {
    // Audio is optional; never block gameplay.
  }
}
