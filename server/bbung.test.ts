import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, ChildProcess } from "child_process";
import { io, Socket } from "socket.io-client";
import type { RoomView } from "../shared/protocol";

/**
 * 뻥 전용 테스트. 카드 순서를 정해 둔 서버를 켜서 뻥이 반드시 나오게 합니다.
 * 나: K♠ K♥ Q♠ Q♥ J♠ / 봇1: K♦ Q♦ A♠ 2♠ 3♠ / 봇2: K♣ Q♣ A♥ 2♥ 3♥
 * 봇은 높은 카드부터 내므로 K, Q 가 나오면 내가 뻥할 수 있습니다.
 */
const PORT = 4568;
const URL = `http://localhost:${PORT}`;
const DECK = "K♠,K♥,Q♠,Q♥,J♠,K♦,Q♦,A♠,2♠,3♠,K♣,Q♣,A♥,2♥,3♥";
let server: ChildProcess;
let logs = "";

beforeAll(async () => {
  server = spawn("node", ["dist/server/index.js"], {
    env: { ...process.env, PORT: String(PORT), JWT_SECRET: "test", BBK_TEST_DECK: DECK },
  });
  server.stdout?.on("data", (d) => (logs += d));
  server.stderr?.on("data", (d) => (logs += d));
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${URL}/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("서버가 안 켜짐\n" + logs);
});
afterAll(() => server?.kill());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function call<T = Record<string, unknown>>(s: Socket, ev: string, p: object = {}): Promise<{ ok: boolean; error?: string } & T> {
  return new Promise((res) => s.emit(ev, p, res));
}

async function setup(difficulty = "easy") {
  const s = io(URL, { transports: ["websocket"], forceNew: true });
  const state = { view: null as RoomView | null, events: [] as { type: string; player?: string; inducer?: string }[] };
  s.on("room:state", (v: RoomView) => (state.view = v));
  s.on("game:event", (e) => state.events.push(e));
  await call(s, "session:hello", { nickname: "뻥테스터" });
  await call(s, "room:create", { settings: { rounds: 1, turnSeconds: 10 } });
  await call(s, "room:addBot", { difficulty });
  await call(s, "room:addBot", { difficulty });
  await call(s, "room:start");
  return { s, state };
}

/** 뻥 버튼이 뜰 때까지 내 차례는 뽑고(J나 낮은 카드부터) 냅니다. */
async function playUntilBbung(s: Socket, state: { view: RoomView | null }, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await sleep(50);
    const v = state.view;
    const g = v?.game;
    if (!v || !g || g.phase === "roundOver" || g.phase === "gameOver") continue;
    if (g.can.bbung) return v;
    if (g.can.draw) await call(s, "game:draw");
    else if (g.can.discard) {
      // 페어(K, Q)는 남기고 나머지 카드부터 냄
      const counts: Record<string, number> = {};
      for (const c of g.myHand) counts[c.slice(0, -1)] = (counts[c.slice(0, -1)] ?? 0) + 1;
      const single = g.myHand.find((c) => counts[c.slice(0, -1)] === 1) ?? g.myHand[0];
      await call(s, "game:discard", { card: single });
    }
  }
  throw new Error("뻥 기회가 오지 않음");
}

describe("뻥", () => {
  it("사람이 0.9초 늦게 눌러도 성공 → 1장 더 내기 → 내 다음 사람 차례, 유도한 봇 +30", async () => {
    const { s, state } = await setup();
    const v = await playUntilBbung(s, state);
    const g = v.game!;
    const inducer = g.pile[g.pile.length - 1].by;
    expect(inducer).not.toBe(v.me);

    await sleep(900); // 사람 반응 시간
    const r = await call(s, "game:bbung", { cards: g.can.bbung });
    expect(r).toMatchObject({ ok: true });
    await sleep(150);

    const after = state.view!.game!;
    expect(after.phase).toBe("bbungExtra");
    expect(after.actor).toBe(v.me);
    expect(after.can.discard).toBe(true);
    expect(after.can.bbung).toBeNull();
    expect(after.can.draw).toBe(false);
    expect(after.myHand).toHaveLength(g.myHand.length - 2);
    expect(state.events.some((e) => e.type === "bbung" && e.player === v.me && e.inducer === inducer)).toBe(true);

    // 같은 뻥을 두 번 눌러도 서버는 거절만 하고 멀쩡함
    expect((await call(s, "game:bbung", { cards: g.can.bbung })).ok).toBe(false);

    expect((await call(s, "game:discard", { card: after.myHand[0] })).ok).toBe(true);
    await sleep(150);
    const next = state.view!.game!;
    const order = Object.keys(next.handCounts);
    if (next.phase === "draw") expect(next.currentPlayer).toBe(order[(order.indexOf(v.me) + 1) % order.length]);
    s.close();
  }, 40_000);

  it("뻥 후 1장 더 안 내고 시간이 지나면 자동으로 냄", async () => {
    const { s, state } = await setup();
    const v = await playUntilBbung(s, state);
    expect((await call(s, "game:bbung", { cards: v.game!.can.bbung })).ok).toBe(true);
    const handAfterBbung = v.game!.myHand.length - 2;
    await sleep(10_800); // 턴 시간 10초
    const g = state.view!.game!;
    expect(g.myHand.length).toBe(handAfterBbung - 1);
    expect(g.phase === "draw" || g.phase === "discard" || g.phase === "roundOver").toBe(true);
    s.close();
  }, 50_000);

  it("다음 사람이 이미 뽑은 뒤에 누르면 친절한 안내 문구로 거절", async () => {
    const { s, state } = await setup();
    const v = await playUntilBbung(s, state);
    const cards = v.game!.can.bbung!;
    // 봇이 뽑을 때까지 기다림 (최소 2초 여유 후 뽑음)
    const end = Date.now() + 5000;
    while (Date.now() < end && state.view!.game!.phase === "draw" && state.view!.game!.actor !== v.me) await sleep(50);
    if (state.view!.game!.actor === v.me) return s.close(); // 내 차례면 이 경우는 해당 없음
    const r = await call(s, "game:bbung", { cards });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/한발 늦었어요|먼저 뻥/);
    s.close();
  }, 40_000);

  it("봇이 다음 차례여도 최소 2초는 뻥할 시간이 있음", async () => {
    const { s, state } = await setup("hard");
    const v = await playUntilBbung(s, state);
    const g = v.game!;
    if (g.actor === v.me) return s.close();
    const seenAt = Date.now();
    while (state.view!.game!.can.bbung) await sleep(20);
    expect(Date.now() - seenAt).toBeGreaterThanOrEqual(1700); // 화면 지연 감안
    s.close();
  }, 40_000);

  it("서버 로그에 오류가 없음", () => {
    expect(logs).not.toMatch(/error|TypeError/i);
  });
});
