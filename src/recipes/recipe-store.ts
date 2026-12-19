// Focus Recipes — atomic one-tap focus environments combining a World,
// clock face, ambient soundscape preset, timer durations, and UI mode.

import { idbDelete, idbGetAll, idbPut } from "../storage/idb";

export interface FocusRecipe {
  id: string;
  name: string;
  worldId: string;
  clockFace: string;
  soundPresetId: string;
  workMins: number;
  breakMins: number;
  longBreakMins: number;
  mode: "home" | "focus" | "ambient";
  builtin?: boolean;
}

export const BUILTIN_RECIPES: readonly FocusRecipe[] = [
  {
    id: "night-coding",
    name: "Night Coding",
    worldId: "midnight-terminal",
    clockFace: "cinematic",
    soundPresetId: "rain-cafe",
    workMins: 50,
    breakMins: 10,
    longBreakMins: 20,
    mode: "focus",
    builtin: true,
  },
  {
    id: "exam-revision",
    name: "Exam Revision",
    worldId: "split-shift",
    clockFace: "minimal",
    soundPresetId: "library",
    workMins: 25,
    breakMins: 5,
    longBreakMins: 15,
    mode: "focus",
    builtin: true,
  },
  {
    id: "rainy-reading",
    name: "Rainy Reading",
    worldId: "monsoon-rain-glass",
    clockFace: "literary",
    soundPresetId: "rain",
    workMins: 45,
    breakMins: 10,
    longBreakMins: 20,
    mode: "ambient",
    builtin: true,
  },
  {
    id: "deep-work-50",
    name: "50/10 Deep Work",
    worldId: "event-horizon",
    clockFace: "cinematic",
    soundPresetId: "space",
    workMins: 50,
    breakMins: 10,
    longBreakMins: 25,
    mode: "focus",
    builtin: true,
  },
  {
    id: "monsoon-focus",
    name: "Monsoon Focus",
    worldId: "aurora",
    clockFace: "minimal",
    soundPresetId: "thunder",
    workMins: 30,
    breakMins: 5,
    longBreakMins: 15,
    mode: "ambient",
    builtin: true,
  },
];

export async function listRecipes(): Promise<FocusRecipe[]> {
  const custom = await idbGetAll<FocusRecipe>("recipes");
  return [...BUILTIN_RECIPES, ...custom];
}

export async function saveRecipe(recipe: FocusRecipe): Promise<void> {
  await idbPut("recipes", { ...recipe, builtin: false });
}

export async function deleteRecipe(id: string): Promise<void> {
  if (BUILTIN_RECIPES.some((r) => r.id === id)) return;
  await idbDelete("recipes", id);
}
