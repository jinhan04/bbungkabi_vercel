import { describe, expect, it } from "vitest";
import { Game } from "./game";
import { STOP_STYLE, chooseDiscard, decideTurn } from "./bot";

const rng = () => 0.5;

function gameWith(hand: string[], phase: "draw" | "discard" = "discard") {
  const g = new Game(["B", "X", "Y"], {}, rng);
  g.startRound();
  g.turn = 0;
  g.phase = phase;
  // 내 손패를 정해 두고, 덱에서 같은 카드는 뺌
  g.deck = g.deck.concat(g.hands.B).filter((c) => !hand.includes(c));
  g.hands.B = [...hand];
  return g;
}

describe("봇 판단", () => {
  it("평소엔 가장 높은 카드를 버림", () => {
    const g = gameWith(["2♠", "5♥", "7♣", "8♦", "K♠", "9♥"]);
    expect(chooseDiscard(g, "B", "hard", rng)).toBe("K♠");
  });

  it("하이 족보가 보이면 높은 카드를 지키고 필요 없는 낮은 카드를 버림", () => {
    const g = gameWith(["K♠", "Q♠", "J♠", "10♠", "9♠", "2♥"]);
    expect(chooseDiscard(g, "B", "hard", rng)).toBe("2♥");
    // 쉬움 봇은 예전처럼 가장 높은 카드
    expect(chooseDiscard(g, "B", "easy", rng)).toBe("K♠");
  });

  it("스트레이트가 보이면 이어지지 않는 카드를 버림", () => {
    const g = gameWith(["3♠", "4♥", "5♣", "6♦", "7♠", "J♥"]);
    expect(chooseDiscard(g, "B", "hard", rng)).toBe("J♥");
    const g2 = gameWith(["3♠", "4♥", "5♣", "6♦", "7♠", "2♥"]);
    // 2를 버리면 3~7 다섯 장 → 2나 8이 오면 스트레이트. 7을 버려도 2~6. 어느 쪽이든 연속 다섯 장을 남겨야 함
    const d = chooseDiscard(g2, "B", "hard", rng);
    expect(["2♥", "7♠"]).toContain(d);
  });

  it("같은 숫자 3장은 0점이라 깨지 않음", () => {
    const g = gameWith(["9♠", "9♥", "9♣", "4♦", "6♠", "8♥"]);
    expect(chooseDiscard(g, "B", "hard", rng)).not.toMatch(/^9/);
  });

  /** 3명이 laps바퀴 돌아 바닥에 카드가 쌓인 상태에서, 주사위(roll)에 따라 봇이 스탑하는지 */
  function stops(hand: string[], laps: number, roll: number, mayGamble = true) {
    const g = gameWith(hand, "draw");
    g.pile = g.deck.splice(0, laps * 3).map((card) => ({ by: "X", card }));
    return decideTurn(g, "B", "normal", () => roll, mayGamble)?.type === "stop";
  }
  const sureHand = ["A♠", "A♥", "2♣", "2♦", "3♠"]; // 9점: 남들보다 확실히 낮음
  const maybeHand = ["A♠", "2♥", "3♣", "4♦", "5♠"]; // 15점: 애매함
  const highHand = ["2♠", "3♥", "4♣", "5♦", "4♠"]; // 18점

  it("2바퀴가 돌기 전에는 손패가 아무리 좋아도 스탑하지 않음", () => {
    expect(stops(sureHand, 1, 0)).toBe(false);
    expect(stops(sureHand, 2, 0)).toBe(true);
  });

  it("손패가 좋아도 가끔은 욕심내서 한 장 더 뽑음", () => {
    const { sure } = STOP_STYLE.normal;
    expect(stops(sureHand, 2, sure - 0.01)).toBe(true);
    expect(stops(sureHand, 2, sure + 0.01)).toBe(false);
  });

  it("애매한 손패로도 가끔 지르지만, 높은 손패로는 안 지름", () => {
    const { gamble } = STOP_STYLE.normal;
    expect(stops(maybeHand, 2, gamble - 0.01)).toBe(true);
    expect(stops(maybeHand, 2, gamble + 0.01)).toBe(false);
    expect(stops(highHand, 2, 0)).toBe(false);
  });

  it("연결이 끊긴 사람을 대신할 때는 애매한 손패로 지르지 않음", () => {
    expect(stops(maybeHand, 2, 0, false)).toBe(false);
    expect(stops(sureHand, 2, 0, false)).toBe(true);
  });
});
