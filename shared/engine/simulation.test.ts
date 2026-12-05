import { describe, expect, it } from "vitest";
import { Game } from "./game";
import { BotAction, decideBbung, decideTurn } from "./bot";
import { Rng } from "./cards";

/** 시드가 있는 난수 (같은 시드면 같은 게임) */
function seeded(seed: number): Rng {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function apply(g: Game, p: string, a: BotAction) {
  switch (a.type) {
    case "draw": return g.draw(p);
    case "discard": return g.discard(p, a.card);
    case "stop": return g.stop(p);
    case "jokbo": return g.declareJokbo(p);
    case "three": return g.declareThree(p);
    case "bbung": return g.bbung(p, a.cards);
  }
}

describe("봇끼리 게임 1,000판 (규칙이 꼬이지 않는지 확인)", () => {
  it("카드 52장이 항상 유지되고, 모든 게임이 정상 종료됨", () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const rng = seeded(seed);
      const n = 1 + (seed % 6);
      const players = Array.from({ length: n }, (_, i) => `P${i}`);
      const g = new Game(players, { rounds: 3, uhbbung: seed % 2 === 0 }, rng);
      let steps = 0;
      while (g.phase !== "gameOver") {
        if (g.phase === "roundOver") {
          expect(g.startRound().ok).toBe(true);
          continue;
        }
        // 가끔 시간 초과
        if (rng() < 0.05) {
          expect(g.timeout().ok).toBe(true);
        } else {
          // 누군가 뻥할 수 있으면 먼저
          const bb = players.map((p) => [p, decideBbung(g, p, "hard", rng)] as const).find(([, a]) => a);
          const [p, a] = bb ?? [g.actor!, decideTurn(g, g.actor!, "normal", rng)!];
          const r = apply(g, p, a!);
          if (!r.ok) throw new Error(`seed ${seed}: ${r.error}`);
        }
        const phase = g.phase as string;
        if (phase !== "roundOver" && phase !== "gameOver") {
          const total = g.deck.length + g.pile.length + players.reduce((s, p) => s + g.hands[p].length, 0);
          expect(total).toBe(52);
        }
        if (++steps > 5000) throw new Error(`seed ${seed}: 게임이 끝나지 않음`);
      }
      expect(g.history).toHaveLength(3);
      expect(g.standings()).toHaveLength(n);
    }
  }, 120_000);
});
