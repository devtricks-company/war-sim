import { SHIPS } from "../model3d/ships";
import { deckHeight, modelFor } from "./models";

/** The decks of ships, as the detailed models have them: how high they are, and where aircraft stand on them. */
interface Deck { top: number; spots: { id: string; /** To the left, and forward of the middle. */ x: number; z: number; turn: number }[] }
const cache = new Map<string, Deck>();
function deckOf(id: string): Deck {
  let d = cache.get(id);
  if (!d) {
    const m = modelFor(id, "navy").length > 90 ? SHIPS[id]?.({ flying: false }) : undefined, l = m?.parked ?? [];
    cache.set(id, (d = { top: l[0]?.z ?? deckHeight(id), spots: l.map((p) => ({ id: p.id, x: p.x, z: m!.len / 2 - p.y, turn: (p.turn * Math.PI) / 180 })) }));
  }
  return d;
}
export const deckTop = (id: string): number => deckOf(id).top;
export const deckSpots = (id: string): Deck["spots"] => deckOf(id).spots;
