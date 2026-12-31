import { clockText } from "../sim";
import { useUi } from "./store";

/** Game clock of the game on the screen: "Day 2, 14:30" of the war, or "Prep day 2, 14:30" before it began. */
export const formatClock = (s: number): string => clockText(s, useUi.getState().world);
