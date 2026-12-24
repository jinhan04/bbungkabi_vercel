import { describe, expect, it } from "vitest";
import { Game } from "./game";
import { chooseDiscard, decideTurn } from "./bot";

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

  it("손패가 꽤 낮아도 게임 초반에는 섣불리 스탑하지 않음", () => {
    const g = gameWith(["A♠", "2♥", "3♣", "4♦", "10♠"], "draw"); // 20점
    expect(decideTurn(g, "B", "hard", rng)).toEqual({ type: "draw" });
    const low = gameWith(["A♠", "A♥", "2♣", "2♦", "3♠"], "draw"); // 9점
    expect(decideTurn(low, "B", "hard", rng)).toEqual({ type: "stop" });
  });
});
