import { describe, expect, it } from "vitest";
import { FREE_CHARACTERS, SHOP, coinReward, ratingChanges, tierOf } from "./progress";

describe("점수 변화", () => {
  it("같은 점수끼리면 이긴 만큼 오르고 진 만큼 내려감", () => {
    expect(ratingChanges([{ id: "a", rating: 1000, rank: 1 }, { id: "b", rating: 1000, rank: 2 }])).toEqual({ a: 16, b: -16 });
  });
  it("동점이면 그대로", () => {
    expect(ratingChanges([{ id: "a", rating: 1000, rank: 1 }, { id: "b", rating: 1000, rank: 1 }])).toEqual({ a: 0, b: 0 });
  });
  it("점수 높은 사람을 이기면 더 많이 오름", () => {
    const strong = ratingChanges([{ id: "a", rating: 1000, rank: 1 }, { id: "b", rating: 1300, rank: 2 }]);
    const weak = ratingChanges([{ id: "a", rating: 1000, rank: 1 }, { id: "b", rating: 700, rank: 2 }]);
    expect(strong.a).toBeGreaterThan(weak.a);
    expect(weak.a).toBeGreaterThan(0);
  });
  it("여러 명이면 등수 순서대로, 한 판 최대 32점", () => {
    const c = ratingChanges([1, 2, 3, 4].map((rank) => ({ id: String(rank), rating: 1000, rank })));
    expect(c).toEqual({ 1: 16, 2: 5, 3: -5, 4: -16 });
  });
  it("0점 아래로 내려가지 않고, 혼자면 변화 없음", () => {
    expect(ratingChanges([{ id: "a", rating: 3, rank: 2 }, { id: "b", rating: 3, rank: 1 }]).a).toBe(-3);
    expect(ratingChanges([{ id: "a", rating: 1000, rank: 1 }])).toEqual({ a: 0 });
  });
});

describe("코인과 티어", () => {
  it("코인: 라운드 5 + 이긴 상대 10, 짧은 판은 승리 보너스 없음, 혼자 하면 0", () => {
    expect(coinReward(5, 3, 3)).toBe(55);
    expect(coinReward(1, 3, 3)).toBe(5);
    expect(coinReward(5, 0, 0)).toBe(0);
  });
  it("티어 경계", () => {
    expect([0, 949, 950, 1000, 1050, 1150, 1300].map((r) => tierOf(r).name)).toEqual(["브론즈", "브론즈", "실버", "실버", "골드", "플래티넘", "다이아"]);
  });
  it("파는 캐릭터는 무료 캐릭터와 겹치지 않음", () => {
    expect(new Set([...FREE_CHARACTERS, ...SHOP.map((s) => s.emoji)]).size).toBe(FREE_CHARACTERS.length + SHOP.length);
  });
});
