import { describe, expect, it } from "vitest";
import { Game, GameEvent, Settings } from "./game";

const h = (s: string) => s.split(" ");
const zero = () => 0;

/** A, B, C 3명. A부터 시작. 손패와 덱을 직접 정해 둡니다. */
function setup(hands: Record<string, string>, deck = "2♣ 3♣ 4♣ 5♣ 6♣ 7♣ 8♣ 9♣", settings: Partial<Settings> = {}) {
  const g = new Game(["A", "B", "C"], { rounds: 2, doubleFinal: false, ...settings }, zero);
  expect(g.startRound().ok).toBe(true);
  for (const [p, cards] of Object.entries(hands)) g.hands[p] = h(cards);
  g.deck = h(deck);
  g.turn = 0;
  return g;
}

function must(r: { ok: boolean; error?: string; events?: GameEvent[] }) {
  if (!r.ok) throw new Error(r.error);
  return r.events!;
}

function roundResult(events: GameEvent[]) {
  const e = events.find((x) => x.type === "roundEnded");
  if (!e || e.type !== "roundEnded") throw new Error("라운드가 안 끝났음");
  return e.result;
}

describe("라운드 시작", () => {
  it("모두 5장씩 받고 덱은 52-5*인원", () => {
    const g = new Game(["A", "B", "C", "D", "E", "F"], {}, Math.random);
    g.startRound();
    for (const p of g.players) expect(g.hands[p]).toHaveLength(5);
    expect(g.deck).toHaveLength(22);
    expect(g.phase).toBe("draw");
  });
  it("2라운드는 직전 라운드 점수가 가장 낮은 사람이 시작", () => {
    const g = setup({ A: "K♠ K♥ Q♣ Q♦ J♠", B: "A♠ 2♥ 3♣ 4♦ 6♠", C: "9♠ 9♥ 8♣ 8♦ 7♠" });
    g.turn = 1; // B 차례에 B가 스탑 (B가 제일 낮음 → 성공)
    must(g.stop("B"));
    const r = must(g.startRound());
    expect(r[0]).toMatchObject({ type: "roundStarted", round: 2, firstPlayer: "B" });
  });
});

describe("기본 턴", () => {
  it("뽑고 내면 다음 사람 차례", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" });
    must(g.draw("A"));
    expect(g.hands.A).toHaveLength(6);
    must(g.discard("A", "5♥"));
    expect(g.currentPlayer).toBe("B");
    expect(g.phase).toBe("draw");
  });
  it("내 차례가 아니면 뽑기/내기 불가", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" });
    expect(g.draw("B").ok).toBe(false);
    expect(g.discard("A", "A♠").ok).toBe(false); // 아직 안 뽑음
  });
  it("손에 없는 카드는 낼 수 없음", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" });
    must(g.draw("A"));
    expect(g.discard("A", "K♠").ok).toBe(false);
  });
});

describe("뻥", () => {
  function afterADiscards7() {
    const g = setup({ A: "7♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 9♥ 8♦ 9♠ 10♥", C: "7♥ 7♦ K♦ J♥ Q♠" });
    must(g.draw("A"));
    must(g.discard("A", "7♠"));
    return g;
  }

  it("내 턴이 아니어도 다음 사람이 뽑기 전이면 뻥 가능, 턴은 뻥한 사람 다음으로", () => {
    const g = afterADiscards7();
    expect(g.bbungOption("C")).toEqual(["7♥", "7♦"]);
    const ev = must(g.bbung("C", ["7♥", "7♦"]));
    expect(ev[0]).toMatchObject({ type: "bbung", player: "C", inducer: "A" });
    expect(g.phase).toBe("bbungExtra");
    expect(g.actor).toBe("C");
    must(g.discard("C", "K♦"));
    expect(g.currentPlayer).toBe("A"); // C 다음은 A (B는 건너뜀)
    expect(g.hands.C).toHaveLength(2);
  });

  it("다음 사람이 뽑으면 뻥 불가", () => {
    const g = afterADiscards7();
    must(g.draw("B"));
    expect(g.bbung("C", ["7♥", "7♦"]).ok).toBe(false);
  });

  it("자기가 낸 카드에는 뻥 불가", () => {
    const g = setup({ A: "7♠ 7♥ 7♦ 4♠ 5♥", B: "6♠ 9♥ 8♦ 9♠ 10♥", C: "2♥ 3♦ K♦ J♥ Q♠" });
    must(g.draw("A"));
    must(g.discard("A", "7♠"));
    expect(g.bbung("A", ["7♥", "7♦"]).ok).toBe(false);
  });

  it("숫자가 다르거나 손에 없는 카드면 불가", () => {
    const g = afterADiscards7();
    expect(g.bbung("C", ["7♥", "K♦"]).ok).toBe(false);
    expect(g.bbung("C", ["7♥", "7♣"]).ok).toBe(false);
  });

  it("뻥이 성공할 때마다 유도한 사람 +30, 연쇄 뻥 가능", () => {
    const g = setup({
      A: "7♠ 2♥ 3♦ 4♠ 5♥",
      B: "K♥ K♣ 8♦ 9♠ 10♥",
      C: "7♥ 7♦ K♦ J♥ Q♠",
    });
    must(g.draw("A"));
    must(g.discard("A", "7♠"));
    must(g.bbung("C", ["7♥", "7♦"])); // A +30
    must(g.discard("C", "K♦"));
    must(g.bbung("B", ["K♥", "K♣"])); // C +30 (연쇄)
    expect(g.bonus).toEqual({ A: 30, B: 0, C: 30 });
  });

  it("뻥으로 손패 0장이면 라운드 즉시 종료", () => {
    const g = setup({ A: "7♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 9♥ 8♦ 9♠ 10♥", C: "7♥ 7♦" });
    must(g.draw("A"));
    must(g.discard("A", "7♠"));
    const r = roundResult(must(g.bbung("C", ["7♥", "7♦"])));
    expect(r.reason).toBe("bbungOut");
    expect(r.final.C).toBe(0);
    expect(r.final.A).toBe(2 + 3 + 4 + 5 + 2 + 30); // 손패(드로우한 2♣ 포함) + 뻥 보너스
  });
});

describe("스탑", () => {
  it("뽑은 뒤에는 스탑 불가", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" });
    must(g.draw("A"));
    expect(g.stop("A").ok).toBe(false);
  });
  it("스탑 성공: 모두 자기 점수", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" });
    const r = roundResult(must(g.stop("A")));
    expect(r.stopFailed).toBe(false);
    expect(r.final).toEqual({ A: 15, B: 40, C: 59 });
  });
  it("스탑 실패: 나 +30, 나보다 같거나 낮은 사람만 0점, 나머지 그대로", () => {
    const g = setup({ A: "6♠ 2♥ 3♦ 4♠ 5♥", B: "A♠ 2♣ 3♣ 4♦ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" });
    // A=20, B=20(같음), C=59
    const r = roundResult(must(g.stop("A")));
    expect(r.stopFailed).toBe(true);
    expect(r.final).toEqual({ A: 50, B: 0, C: 59 });
  });
});

describe("족보 / 3장 선언", () => {
  it("뽑은 뒤 6장이 족보면 선언 가능, 선언자는 족보 점수", () => {
    const g = setup({ A: "9♠ 10♥ J♣ Q♦ K♠", B: "6♠ 7♥ 8♦ 9♥ 10♠", C: "J♠ Q♥ K♦ J♥ Q♠" }, "A♥ 2♣");
    must(g.draw("A"));
    const r = roundResult(must(g.declareJokbo("A")));
    expect(r.reason).toBe("jokbo");
    expect(r.jokbo).toBe("straight");
    expect(r.final.A).toBe(-56);
    expect(r.final.B).toBe(40);
  });
  it("족보가 아니면 선언 불가", () => {
    const g = setup({ A: "2♠ 10♥ J♣ Q♦ K♠", B: "6♠ 7♥ 8♦ 9♥ 10♠", C: "J♠ Q♥ K♦ J♥ Q♠" }, "5♥ 2♣");
    must(g.draw("A"));
    expect(g.declareJokbo("A").ok).toBe(false);
  });
  it("2장에서 뽑아 3장이 전부 같은 숫자면 종료 선언, 선언자 0점", () => {
    const g = setup({ A: "8♠ 8♥", B: "6♠ 7♥ 8♦ 9♥ 10♠", C: "J♠ Q♥ K♦ J♥ Q♠" }, "8♣ 2♣");
    must(g.draw("A"));
    const r = roundResult(must(g.declareThree("A")));
    expect(r.reason).toBe("threeOfAKind");
    expect(r.final.A).toBe(0);
  });
});

describe("덱 소진", () => {
  it("마지막 장을 뽑고 1장을 내면 라운드 종료", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" }, "K♣");
    must(g.draw("A"));
    const r = roundResult(must(g.discard("A", "K♣")));
    expect(r.reason).toBe("deckEmpty");
    expect(r.final.A).toBe(15);
  });
  it("마지막 장을 뽑았을 때 6장이 족보면 족보 선언 가능", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" }, "6♣");
    must(g.draw("A"));
    expect(roundResult(must(g.declareJokbo("A"))).reason).toBe("jokbo");
  });
});

describe("시간 초과", () => {
  it("뽑기 전이면 자동으로 뽑고 가장 높은 카드를 냄, 어벙 꺼짐이면 벌점 없음", () => {
    const g = setup({ A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" }, "9♣ 2♣");
    must(g.timeout());
    expect(g.hands.A).toEqual(h("A♠ 2♥ 3♦ 4♠ 5♥"));
    expect(g.lastPlayed).toEqual({ by: "A", card: "9♣" });
    expect(g.currentPlayer).toBe("B");
    expect(g.penalty.A).toBe(0);
  });
  it("어벙 켜짐이면 +10점이 라운드 점수에 더해짐", () => {
    const g = setup(
      { A: "A♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 7♥ 8♦ 9♠ 10♥", C: "J♠ Q♥ K♦ J♥ Q♠" },
      "9♣ 2♣ 3♣",
      { uhbbung: true },
    );
    must(g.timeout()); // A
    must(g.draw("B"));
    must(g.discard("B", "10♥"));
    const r = roundResult(must(g.stop("C")));
    expect(r.penalty.A).toBe(10);
    expect(r.final.A).toBe(0 + 10); // 스탑 실패로 A는 0점, 벌점은 그대로 더해짐
  });
  it("뻥 후 추가 1장 단계에서 시간 초과면 뻥한 사람이 자동으로 냄", () => {
    const g = setup({ A: "7♠ 2♥ 3♦ 4♠ 5♥", B: "6♠ 9♥ 8♦ 9♠ 10♥", C: "7♥ 7♦ K♦ J♥ Q♠" });
    must(g.draw("A"));
    must(g.discard("A", "7♠"));
    must(g.bbung("C", ["7♥", "7♦"]));
    must(g.timeout());
    expect(g.lastPlayed).toEqual({ by: "C", card: "K♦" });
    expect(g.currentPlayer).toBe("A");
  });
});

describe("게임 종료", () => {
  it("마지막 라운드 2배, 동점은 공동 순위", () => {
    const g = new Game(["A", "B"], { rounds: 1, doubleFinal: true }, zero);
    must(g.startRound());
    g.hands = { A: h("A♠ 2♥ 3♦ 4♠ 5♥"), B: h("A♥ 2♠ 3♣ 4♦ 5♦") };
    g.turn = 0;
    const ev = must(g.stop("A")); // 15 vs 15 → 실패: A=(15+30)*2, B=0
    const end = ev.find((e) => e.type === "gameEnded");
    expect(g.phase).toBe("gameOver");
    expect(end).toMatchObject({
      standings: [
        { player: "B", total: 0, rank: 1 },
        { player: "A", total: 90, rank: 2 },
      ],
    });
  });
  it("동점이면 공동 1등", () => {
    const g = new Game(["A", "B"], { rounds: 1, doubleFinal: false }, zero);
    must(g.startRound());
    g.hands = { A: h("A♠ 2♥ 3♦ 4♠ 5♥"), B: h("A♥ 2♠ 3♣ 4♦ 5♦") };
    g.deck = h("K♣");
    g.turn = 0;
    must(g.draw("A"));
    must(g.discard("A", "K♣"));
    expect(g.standings().map((s) => s.rank)).toEqual([1, 1]);
  });
  it("모든 라운드가 끝나면 새 라운드 시작 불가", () => {
    const g = new Game(["A"], { rounds: 1 }, zero);
    must(g.startRound());
    must(g.stop("A"));
    expect(g.startRound().ok).toBe(false);
  });
});
