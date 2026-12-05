// 카드 표현: "A♠", "10♥", "K♦" 처럼 숫자(랭크) + 무늬
export const SUITS = ["♠", "♥", "♣", "♦"] as const;
export const RANKS = [
  "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
] as const;

export type Card = string;
export type Rank = (typeof RANKS)[number];

export function rankOf(card: Card): Rank {
  return card.slice(0, -1) as Rank;
}

/** 점수용 값: A=1, J=11, Q=12, K=13 */
export function valueOf(card: Card): number {
  const r = rankOf(card);
  if (r === "A") return 1;
  if (r === "J") return 11;
  if (r === "Q") return 12;
  if (r === "K") return 13;
  return Number(r);
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(`${r}${s}`);
  return deck;
}

/** 0 이상 1 미만의 난수를 돌려주는 함수. 테스트에서는 고정된 값을 넣습니다. */
export type Rng = () => number;

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function sameRank(a: Card, b: Card): boolean {
  return rankOf(a) === rankOf(b);
}
