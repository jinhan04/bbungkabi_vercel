import { describe, expect, it } from "vitest";
import { bestJokbo, handScore, isBagaji, isStraight, isThreeOfAKindHand } from "./scoring";

const h = (s: string) => s.split(" ");

describe("손패 점수", () => {
  it("기본은 합계 (A=1, J=11, Q=12, K=13)", () => {
    expect(handScore(h("A♠ 5♥ J♣ Q♦ K♠"))).toBe(1 + 5 + 11 + 12 + 13);
  });
  it("같은 숫자 정확히 3장은 0점, 나머지만 합계", () => {
    expect(handScore(h("7♠ 7♥ 7♣ 2♦ 3♠"))).toBe(5);
  });
  it("같은 숫자 4장은 그냥 합계", () => {
    expect(handScore(h("7♠ 7♥ 7♣ 7♦ 3♠"))).toBe(31);
  });
  it("손패 3장 전부 같은 숫자면 0점", () => {
    expect(handScore(h("K♠ K♥ K♣"))).toBe(0);
    expect(isThreeOfAKindHand(h("K♠ K♥ K♣"))).toBe(true);
    expect(isThreeOfAKindHand(h("K♠ K♥ Q♣"))).toBe(false);
  });
  it("빈 손패는 0점", () => {
    expect(handScore([])).toBe(0);
  });
});

describe("스트레이트", () => {
  it("A를 1로 쓰는 A-2-3-4-5-6", () => {
    expect(isStraight(h("A♠ 2♥ 3♣ 4♦ 5♠ 6♥"))).toBe(true);
  });
  it("A를 K 다음으로 쓰는 9-10-J-Q-K-A", () => {
    expect(isStraight(h("9♠ 10♥ J♣ Q♦ K♠ A♥"))).toBe(true);
  });
  it("K-A-2처럼 넘어가는 건 안 됨", () => {
    expect(isStraight(h("J♠ Q♥ K♣ A♦ 2♠ 3♥"))).toBe(false);
  });
  it("6장이 아니면 스트레이트 아님", () => {
    expect(isStraight(h("2♠ 3♥ 4♣ 5♦ 6♠"))).toBe(false);
  });
});

describe("족보", () => {
  it("스트레이트는 -합계 (A는 1로 계산)", () => {
    expect(bestJokbo(h("9♠ 10♥ J♣ Q♦ K♠ A♥"))).toEqual({ type: "straight", score: -(9 + 10 + 11 + 12 + 13 + 1) });
  });
  it("페어페어페어는 0점", () => {
    expect(bestJokbo(h("5♠ 5♥ 8♣ 8♦ 9♠ 9♥"))).toEqual({ type: "pairPairPair", score: 0 });
  });
  it("트리플트리플은 0점", () => {
    expect(bestJokbo(h("5♠ 5♥ 5♣ 8♦ 8♠ 8♥"))).toEqual({ type: "tripleTriple", score: 0 });
  });
  it("로우(합계 14 이하)는 -100", () => {
    expect(bestJokbo(h("A♠ A♥ 2♣ 3♦ 3♠ 4♥"))).toEqual({ type: "low", score: -100 });
  });
  it("하이(합계 65 이상)는 -합계", () => {
    expect(bestJokbo(h("K♠ K♥ Q♣ Q♦ J♠ 10♥"))?.score).toBe(-71);
  });
  it("여러 족보에 해당하면 가장 유리한 점수", () => {
    // 페어페어페어(0) 이면서 로우(-100)
    expect(bestJokbo(h("A♠ A♥ 2♣ 2♦ 3♠ 3♥"))).toEqual({ type: "low", score: -100 });
    // 트리플트리플(0) 이면서 하이(-75)
    expect(bestJokbo(h("K♠ K♥ K♣ Q♦ Q♠ Q♥"))).toEqual({ type: "high", score: -75 });
  });
  it("족보가 아니면 null", () => {
    expect(bestJokbo(h("2♠ 5♥ 7♣ 9♦ J♠ K♥"))).toBeNull();
  });
});

describe("바가지 알림", () => {
  it("2장 페어", () => {
    expect(isBagaji(h("7♠ 7♥"))).toBe(true);
    expect(isBagaji(h("7♠ 8♥"))).toBe(false);
  });
  it("5장 풀하우스", () => {
    expect(isBagaji(h("7♠ 7♥ 7♣ 2♦ 2♠"))).toBe(true);
    expect(isBagaji(h("7♠ 7♥ 3♣ 2♦ 2♠"))).toBe(false);
  });
});
