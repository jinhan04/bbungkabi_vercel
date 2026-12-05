import { Card, Rng } from "./cards";
import { Game, highestCard } from "./game";
import { handScore, isThreeOfAKindHand } from "./scoring";

export type Difficulty = "easy" | "normal" | "hard";

export type BotAction =
  | { type: "draw" }
  | { type: "discard"; card: Card }
  | { type: "stop" }
  | { type: "jokbo" }
  | { type: "three" }
  | { type: "bbung"; cards: Card[] };

/** 봇이 자기 차례(또는 뻥 후 추가 1장)에 할 행동을 고릅니다. */
export function decideTurn(game: Game, bot: string, difficulty: Difficulty, rng: Rng): BotAction | null {
  if (game.actor !== bot) return null;
  const hand = game.hands[bot];

  if (game.phase === "bbungExtra") return { type: "discard", card: highestCard(hand) };

  if (game.phase === "draw") {
    if (shouldStop(hand, game.deck.length, difficulty, rng)) return { type: "stop" };
    return { type: "draw" };
  }

  if (game.phase === "discard") {
    if (game.canDeclareJokbo(bot)) return { type: "jokbo" };
    if (isThreeOfAKindHand(hand)) return { type: "three" };
    return { type: "discard", card: highestCard(hand) };
  }
  return null;
}

/** 다른 사람이 낸 카드에 뻥할지. 쉬움 봇은 가끔 놓칩니다. */
export function decideBbung(game: Game, bot: string, difficulty: Difficulty, rng: Rng): BotAction | null {
  const cards = game.bbungOption(bot);
  if (!cards) return null;
  const missChance = difficulty === "easy" ? 0.3 : difficulty === "normal" ? 0.1 : 0;
  if (rng() < missChance) return null;
  return { type: "bbung", cards };
}

function shouldStop(hand: Card[], deckLeft: number, difficulty: Difficulty, rng: Rng): boolean {
  let threshold = difficulty === "easy" ? 20 : difficulty === "hard" ? 12 : 16;
  if (deckLeft <= 10) threshold += 2;
  threshold += Math.floor(rng() * 5) - 2;
  return handScore(hand) <= threshold;
}

/** 봇이 생각하는 시간 (ms) */
export function thinkMs(difficulty: Difficulty, rng: Rng): number {
  const [min, max] = difficulty === "hard" ? [700, 1400] : difficulty === "normal" ? [600, 1200] : [500, 1000];
  return Math.floor(min + rng() * (max - min));
}

