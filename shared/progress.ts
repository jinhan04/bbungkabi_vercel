/**
 * 점수(랭킹) · 코인 · 캐릭터 규칙. 서버와 화면이 같이 씁니다.
 * 숫자를 바꾸고 싶으면 이 파일만 고치면 됩니다. (설명: docs/RECORDS.md)
 */

// ───────── 점수 ─────────

export const START_RATING = 1000;
/** 이보다 짧은 판은 점수에 반영하지 않음 */
export const RATED_MIN_ROUNDS = 3;
/** 한 판에 오르내리는 최대 점수 */
const K = 32;

export const TIERS = [
  { name: "다이아", min: 1300, className: "bg-sky-200 text-sky-900" },
  { name: "플래티넘", min: 1150, className: "bg-teal-200 text-teal-900" },
  { name: "골드", min: 1050, className: "bg-gold text-amber-950" },
  { name: "실버", min: 950, className: "bg-slate-300 text-slate-800" },
  { name: "브론즈", min: 0, className: "bg-amber-700 text-white" },
] as const;

export function tierOf(rating: number) {
  return TIERS.find((t) => rating >= t.min) ?? TIERS[TIERS.length - 1];
}

/**
 * 판이 끝났을 때 각자의 점수 변화. (여러 명이 하는 게임용 엘로 방식)
 * 함께 한 사람들을 한 명씩 비교해서, 나보다 점수가 높은 사람을 이기면 많이 오르고
 * 낮은 사람에게 지면 많이 내려갑니다.
 */
export function ratingChanges(players: { id: string; rating: number; rank: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of players) {
    let sum = 0;
    for (const q of players) {
      if (q === p) continue;
      const expected = 1 / (1 + 10 ** ((q.rating - p.rating) / 400));
      const actual = p.rank < q.rank ? 1 : p.rank === q.rank ? 0.5 : 0;
      sum += actual - expected;
    }
    const change = players.length > 1 ? Math.round((K * sum) / (players.length - 1)) : 0;
    out[p.id] = Math.max(-p.rating, change) + 0; // 점수는 0점 아래로 내려가지 않음 (+0은 -0 방지)
  }
  return out;
}

// ───────── 코인 ─────────

export const START_COINS = 100;
/** 하루(한국 시간)에 게임으로 얻을 수 있는 최대 코인 */
export const DAILY_COIN_MAX = 500;

/** 한 판 보상: 라운드마다 5코인 + (3라운드 이상이면) 이긴 상대 한 명마다 10코인 */
export function coinReward(rounds: number, beaten: number, opponents: number): number {
  if (opponents < 1) return 0;
  return rounds * 5 + (rounds >= RATED_MIN_ROUNDS ? beaten * 10 : 0);
}

// ───────── 캐릭터 ─────────

export const FREE_CHARACTERS = ["🐶", "🐱", "🦊", "🐰", "🐻", "🐼", "🐯", "🦁", "🐸", "🐷", "🐵", "🐧"];

/** 코인으로 사는 캐릭터와 가격 */
export const SHOP: { emoji: string; name: string; price: number }[] = [
  { emoji: "🐹", name: "햄스터", price: 100 },
  { emoji: "🐨", name: "코알라", price: 200 },
  { emoji: "🐙", name: "문어", price: 200 },
  { emoji: "🦉", name: "부엉이", price: 300 },
  { emoji: "🦔", name: "고슴도치", price: 300 },
  { emoji: "🦝", name: "너구리", price: 500 },
  { emoji: "🦩", name: "플라밍고", price: 500 },
  { emoji: "🦈", name: "상어", price: 800 },
  { emoji: "🐳", name: "고래", price: 800 },
  { emoji: "🦖", name: "공룡", price: 1200 },
  { emoji: "🦄", name: "유니콘", price: 2000 },
  { emoji: "🐲", name: "용", price: 3000 },
];

export const shopItem = (emoji: string) => SHOP.find((s) => s.emoji === emoji);
