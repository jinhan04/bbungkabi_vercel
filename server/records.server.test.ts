import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, ChildProcess } from "child_process";
import { io, Socket } from "socket.io-client";
import jwt from "jsonwebtoken";
import type { MyProfile, RankingRow, RoomView } from "../shared/protocol";

/** 실제 서버를 켜고 게임을 끝까지 해서 점수·코인이 저장되는지 확인 */
const PORT = 4571;
const URL = `http://localhost:${PORT}`;
let server: ChildProcess;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeAll(async () => {
  server = spawn("node", ["dist/server/index.js"], { env: { ...process.env, PORT: String(PORT), JWT_SECRET: "test", DATABASE_URL: "memory" } });
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${URL}/health`)).ok) return;
    } catch {}
    await sleep(100);
  }
  throw new Error("서버가 안 켜짐");
}, 30_000);
afterAll(() => server?.kill());

type Reply = { ok: boolean; error?: string; code?: string; emoji?: string; records?: boolean; profile?: MyProfile; ranking?: RankingRow[] };
const call = (s: Socket, ev: string, p: object = {}): Promise<Reply> => new Promise((res) => s.emit(ev, p, res));

/** 화면이 시키는 대로, 스탑할 수 있으면 바로 스탑하는 사람 (판이 빨리 끝나게) */
async function player(nickname: string, kakao: boolean, emoji = "🐶") {
  const s = io(URL, { transports: ["websocket"], forceNew: true });
  const c = { s, view: null as RoomView | null, hello: {} as Reply, stale: false };
  s.on("room:state", (v: RoomView) => {
    c.view = v;
    if (v.status === "playing" && v.record) c.stale = true;
    if (!v.game) return;
    if (v.game.phase === "roundOver" && !v.game.ready.includes(v.me)) s.emit("game:ready", {}, () => {});
    else if (v.game.can.stop) s.emit("game:stop", {}, () => {});
  });
  const token = kakao ? jwt.sign({ sub: `kakao:${nickname}` }, "test") : undefined;
  c.hello = await call(s, "session:hello", { nickname, emoji, token });
  return c;
}

describe("점수·코인 저장 (서버)", () => {
  it("카카오 2명 + 게스트로 3라운드를 하면 저장되고 화면에 알려 줌", async () => {
    const a = await player("가", true), b = await player("나", true), g = await player("손님", false);
    expect(a.hello.records).toBe(true);
    const code = (await call(a.s, "room:create", { settings: { rounds: 3 } })).code;
    await call(b.s, "room:join", { code });
    await call(g.s, "room:join", { code });
    await call(a.s, "room:start");
    for (let i = 0; i < 300 && a.view?.record?.status !== "saved"; i++) await sleep(50);

    const ra = a.view!.record!, rb = b.view!.record!;
    if (ra.status !== "saved" || rb.status !== "saved") throw new Error("저장 안 됨");
    expect(ra.rated).toBe(true);
    expect(ra.ratingChange + rb.ratingChange).toBe(0);
    expect(ra.coins).toBeGreaterThanOrEqual(15);
    expect(g.view!.status).toBe("finished");
    expect(g.view!.record).toBeNull();

    const pa = (await call(a.s, "profile:get")).profile!;
    expect(pa).toMatchObject({ rating: ra.rating, coins: 100 + ra.coins, games: 1 });
    expect((await call(g.s, "ranking:get")).ranking).toHaveLength(2);
    expect((await call(g.s, "profile:get")).ok).toBe(false);

    // 다음 판을 시작하면 지난 판의 보상은 사라짐
    await call(a.s, "room:start");
    await sleep(50);
    expect(a.stale).toBe(false);
    for (const p of [a, b, g]) p.s.close();
  }, 30_000);

  it("사지 않은 캐릭터는 못 쓰고, 사면 쓸 수 있음", async () => {
    expect((await player("손님", false, "🐹")).hello.emoji).toBe("🐶");
    const a = await player("다", true, "🐹");
    expect(a.hello.emoji).toBe("🐶");
    await call(a.s, "profile:get");
    expect((await call(a.s, "profile:buy", { emoji: "🐹" })).profile).toMatchObject({ coins: 0, characters: ["🐹"] });
    expect((await call(a.s, "session:hello", { nickname: "다", emoji: "🐹" })).emoji).toBe("🐹");
    a.s.close();
  });
});
