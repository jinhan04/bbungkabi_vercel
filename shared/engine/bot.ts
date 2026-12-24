import { Card, Rng, createDeck, rankOf } from "./cards";
import { Game, highestCard } from "./game";
import { bestJokbo, handScore, isThreeOfAKindHand } from "./scoring";

export type Difficulty = "easy" | "normal" | "hard";

export type BotAction =
  | { type: "draw" }
  | { type: "discard"; card: Card }
  | { type: "stop" }
  | { type: "jokbo" }
  | { type: "three" }
  | { type: "bbung"; cards: Card[] };

/**
 * 봇의 판단. 봇은 사람과 똑같이 "보이는 정보"만 씁니다:
 * 내 손패, 바닥에 나온 카드, 남들 카드 장수, 덱 장수. (남의 손패나 덱 순서는 안 봄)
 * mayGamble: 연결이 끊긴 사람을 대신할 때는 false → 그 사람 점수로 무리한 스탑을 하지 않음
 */
export function decideTurn(game: Game, bot: string, difficulty: Difficulty, rng: Rng, mayGamble = true): BotAction | null {
  if (game.actor !== bot) return null;
  const hand = game.hands[bot];

  if (game.phase === "bbungExtra") return { type: "discard", card: chooseDiscard(game, bot, difficulty, rng) };

  if (game.phase === "draw") {
    if (shouldStop(game, bot, difficulty, rng, mayGamble)) return { type: "stop" };
    return { type: "draw" };
  }

  if (game.phase === "discard") {
    if (game.canDeclareJokbo(bot)) return { type: "jokbo" };
    if (isThreeOfAKindHand(hand)) return { type: "three" };
    return { type: "discard", card: chooseDiscard(game, bot, difficulty, rng) };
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

// ───────── 보이는 정보 ─────────

/** 내 손패와 바닥에 없는 카드 = 아직 모르는 카드 (덱 + 남의 손패) */
function unknownCards(game: Game, bot: string): Card[] {
  const seen = new Set<Card>([...game.hands[bot], ...game.pile.map((p) => p.card)]);
  return createDeck().filter((c) => !seen.has(c));
}

function opponents(game: Game, bot: string): number[] {
  return game.players.filter((p) => p !== bot).map((p) => game.hands[p].length);
}

// ───────── 어떤 카드를 버릴까 ─────────

/**
 * 버릴 카드 고르기.
 * - 쉬움: 그냥 가장 높은 카드
 * - 보통/어려움: 카드마다 "버리고 남는 손패의 기대 점수"를 계산해서 가장 좋은 것을 버림
 *   · 기본은 남는 점수가 낮을수록 좋음 (그래서 보통은 높은 카드를 버림)
 *   · 다음에 1장 뽑았을 때 족보가 될 확률을 계산해서, 족보가 보이면 필요 없는 카드를 버림
 *   · 페어는 뻥 기회라서 조금 아낌
 *   · (어려움) 남이 뻥할 수 있을 것 같은 카드는 피함 (뻥 당하면 +30)
 */
export function chooseDiscard(game: Game, bot: string, difficulty: Difficulty, rng: Rng): Card {
  const hand = game.hands[bot];
  if (difficulty === "easy" || hand.length <= 1) return highestCard(hand);

  const unknown = unknownCards(game, bot);
  const opp = opponents(game, bot);
  const canDrawAgain = game.deck.length > 0;
  let best: Card = highestCard(hand);
  let bestValue = Infinity;
  const tried = new Set<string>();

  for (const card of hand) {
    if (tried.has(card)) continue;
    tried.add(card);
    const rest = hand.filter((c) => c !== card);
    let value = expectedHandValue(rest, unknown.filter((c) => c !== card), canDrawAgain);
    if (difficulty === "hard") value += 30 * bbungRisk(card, hand, game, unknown.length, opp);
    if (difficulty === "normal") value += (rng() - 0.5) * 6; // 보통은 가끔 실수함
    if (value < bestValue - 1e-9) {
      bestValue = value;
      best = card;
    }
  }
  return best;
}

/** 남은 손패의 기대 점수 (낮을수록 좋음) */
function expectedHandValue(rest: Card[], unknown: Card[], canDrawAgain: boolean): number {
  const base = handScore(rest);
  let value = base;

  // 페어는 뻥 기회 (같은 숫자가 나오면 2장을 한 번에 털 수 있음)
  const counts = new Map<string, number>();
  for (const c of rest) counts.set(rankOf(c), (counts.get(rankOf(c)) ?? 0) + 1);
  for (const n of counts.values()) if (n === 2) value -= 2;

  // 다음에 1장 뽑으면 6장 → 족보가 될 확률과 이득
  if (canDrawAgain && rest.length === 5 && unknown.length > 0) {
    let gain = 0;
    for (const u of unknown) {
      const j = bestJokbo([...rest, u]);
      if (j) gain += Math.min(0, j.score - base);
    }
    value += (0.85 * gain) / unknown.length;
  }
  return value;
}

/** 이 카드를 냈을 때 다른 사람이 뻥할 확률 (보이는 정보로 추정) */
function bbungRisk(card: Card, hand: Card[], game: Game, poolSize: number, opp: number[]): number {
  const r = rankOf(card);
  const seen = hand.filter((c) => rankOf(c) === r).length + game.pile.filter((p) => rankOf(p.card) === r).length;
  const left = 4 - seen; // 남들 손이나 덱에 있을 수 있는 같은 숫자
  if (left < 2 || poolSize <= 0) return 0;
  let none = 1;
  for (const k of opp) none *= 1 - atLeastTwo(poolSize, left, k);
  return 1 - none;
}

/** N장 중 같은 숫자 m장이 섞여 있을 때, k장을 받으면 그중 2장 이상일 확률 */
function atLeastTwo(N: number, m: number, k: number): number {
  if (k < 2 || N < k) return 0;
  const choose = (n: number, r: number) => {
    if (r < 0 || r > n) return 0;
    let x = 1;
    for (let i = 0; i < r; i++) x = (x * (n - i)) / (i + 1);
    return x;
  };
  const total = choose(N, k);
  const p0 = choose(N - m, k) / total;
  const p1 = (m * choose(N - m, k - 1)) / total;
  return Math.max(0, 1 - p0 - p1);
}

// ───────── 스탑할까 ─────────

/**
 * 봇의 스탑 성격. 재미를 위해 일부러 완벽하지 않게 만든 값이라, 난이도를 바꾸고 싶으면 여기 숫자만 고치면 됩니다.
 * - sure: 이길 것 같은 손패일 때, 이번 턴에 바로 스탑할 확률 (나머지는 "한 장만 더!" 하고 욕심냄)
 * - gamble: 이길지 애매한 손패일 때, 그냥 질러 볼 확률 (여기서 스탑 실패가 나옴)
 */
export const STOP_STYLE: Record<Difficulty, { sure: number; gamble: number }> = {
  easy: { sure: 0.3, gamble: 0.5 },
  normal: { sure: 0.4, gamble: 0.4 },
  hard: { sure: 0.6, gamble: 0.2 },
};

/** 이만큼 돌기 전에는 봇이 스탑하지 않음 (사람이 뭘 해 보기도 전에 끝나면 재미없으니까) */
const MIN_LAPS_BEFORE_STOP = 2;

/** 질러 보는 스탑도 손패가 이 점수 이하일 때만 (터무니없는 스탑은 안 함) */
const MAX_GAMBLE_SCORE = 15;

/**
 * 남들 점수는 모르니 "카드 장수 × 장당 예상 점수"로 추정하고, 내 점수와 비교합니다.
 * 게임이 진행될수록 다들 낮은 카드만 남기므로 장당 예상 점수가 내려갑니다.
 */
function shouldStop(game: Game, bot: string, difficulty: Difficulty, rng: Rng, mayGamble: boolean): boolean {
  const mine = handScore(game.hands[bot]);
  const opp = opponents(game, bot);
  if (opp.length === 0) return mine <= 10;
  if (mine > 20) return false;

  const laps = game.pile.length / game.players.length;
  if (laps < MIN_LAPS_BEFORE_STOP) return false;

  const perCard = Math.max(2.2, 6.5 - 0.8 * laps); // 1바퀴 돌 때마다 장당 0.8점씩 낮아진다고 봄
  const minOpp = Math.min(...opp.map((k) => k * perCard));
  const { sure, gamble } = STOP_STYLE[difficulty];

  if (mine <= minOpp * 0.5) return rng() < sure;
  if (mayGamble && mine <= Math.min(minOpp, MAX_GAMBLE_SCORE)) return rng() < gamble;
  return false;
}

/** 봇이 생각하는 시간 (ms) */
export function thinkMs(difficulty: Difficulty, rng: Rng): number {
  const [min, max] = difficulty === "hard" ? [700, 1400] : difficulty === "normal" ? [600, 1200] : [500, 1000];
  return Math.floor(min + rng() * (max - min));
}
