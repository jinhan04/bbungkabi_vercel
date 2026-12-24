import { Card, rankOf, valueOf } from "./cards";

export type JokboType = "straight" | "pairPairPair" | "tripleTriple" | "low" | "high";

const sum = (cards: Card[]) => cards.reduce((s, c) => s + valueOf(c), 0);

function rankCounts(cards: Card[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of cards) m.set(rankOf(c), (m.get(rankOf(c)) ?? 0) + 1);
  return m;
}

/**
 * 6장 연속인지. A는 1(A-2-3…) 또는 K 다음(…Q-K-A)으로만 쓸 수 있고
 * K-A-2처럼 넘어가는 것은 안 됩니다.
 */
export function isStraight(cards: Card[]): boolean {
  if (cards.length !== 6) return false;
  const low = cards.map(valueOf).sort((a, b) => a - b);
  const consecutive = (v: number[]) => v.every((x, i) => i === 0 || x === v[i - 1] + 1);
  if (consecutive(low)) return true;
  const high = cards.map((c) => (rankOf(c) === "A" ? 14 : valueOf(c))).sort((a, b) => a - b);
  return consecutive(high);
}

/** 6장 손패가 해당하는 족보 목록 */
export function jokbosOf(cards: Card[]): JokboType[] {
  if (cards.length !== 6) return [];
  const counts = [...rankCounts(cards).values()];
  const total = sum(cards);
  const found: JokboType[] = [];
  if (isStraight(cards)) found.push("straight");
  if (counts.length === 3 && counts.every((c) => c === 2)) found.push("pairPairPair");
  if (counts.length === 2 && counts.every((c) => c === 3)) found.push("tripleTriple");
  if (total <= 14) found.push("low");
  if (total >= 65) found.push("high");
  return found;
}

export function jokboScore(type: JokboType, cards: Card[]): number {
  switch (type) {
    case "straight":
    case "high":
      return -sum(cards);
    case "low":
      return -100;
    default:
      return 0;
  }
}

/** 족보가 여러 개면 가장 낮은(유리한) 점수. 족보가 없으면 null */
export function bestJokbo(cards: Card[]): { type: JokboType; score: number } | null {
  let best: { type: JokboType; score: number } | null = null;
  for (const type of jokbosOf(cards)) {
    const score = jokboScore(type, cards);
    if (!best || score < best.score) best = { type, score };
  }
  return best;
}

/** 족보가 아닌 일반 손패 점수: 합계, 단 같은 숫자 정확히 3장은 0점 (4장은 그냥 합계) */
export function handScore(cards: Card[]): number {
  const counts = rankCounts(cards);
  const triples = [...counts.entries()].filter(([, n]) => n === 3).map(([r]) => r);
  if (triples.length === 1) {
    return sum(cards.filter((c) => rankOf(c) !== triples[0]));
  }
  return sum(cards);
}

/** 손패가 정확히 3장이고 전부 같은 숫자인지 (3장 종료 선언 조건) */
export function isThreeOfAKindHand(cards: Card[]): boolean {
  return cards.length === 3 && rankCounts(cards).size === 1;
}

/** 바가지 알림 조건: 2장 페어, 또는 5장 풀하우스 */
export function isBagaji(cards: Card[]): boolean {
  const counts = [...rankCounts(cards).values()].sort((a, b) => b - a);
  if (cards.length === 2) return counts[0] === 2;
  if (cards.length === 5) return counts[0] === 3 && counts[1] === 2;
  return false;
}
