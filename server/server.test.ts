import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, ChildProcess } from "child_process";
import { io, Socket } from "socket.io-client";
import type { RoomView } from "../shared/protocol";

/**
 * 실제 서버를 켜고 접속해서 확인하는 테스트.
 * (먼저 `npm run build-server`로 dist/ 를 만들어야 합니다. `npm test`가 알아서 합니다.)
 */
const PORT = 4567;
const URL = `http://localhost:${PORT}`;
let server: ChildProcess;
let logs = "";

beforeAll(async () => {
  server = spawn("node", ["dist/server/index.js"], { env: { ...process.env, PORT: String(PORT), JWT_SECRET: "test" } });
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

function client(): Socket {
  return io(URL, { transports: ["websocket"], forceNew: true });
}
function call<T = Record<string, unknown>>(s: Socket, ev: string, p: object = {}): Promise<{ ok: boolean; error?: string } & T> {
  return new Promise((res) => s.emit(ev, p, res));
}
async function alive() {
  return (await fetch(`${URL}/health`)).ok;
}

describe("게임 서버", () => {
  it("이상한 요청을 보내도 서버가 꺼지지 않음", async () => {
    const s = client();
    // 로그인 전 요청
    expect((await call(s, "game:stop")).ok).toBe(false);
    await call(s, "session:hello", { nickname: "해커" });
    // 방 없이 게임 요청, 이상한 값들
    for (const ev of ["game:stop", "game:draw", "game:jokbo", "game:three", "game:ready", "room:start", "chat:send"]) {
      expect((await call(s, ev, { roomCode: "NOPE" })).ok).toBe(false);
    }
    expect((await call(s, "game:discard", { card: { evil: true } })).ok).toBe(false);
    expect((await call(s, "game:bbung", { cards: "not-array" })).ok).toBe(false);
    expect((await call(s, "room:join", { code: null })).ok).toBe(false);
    s.emit("game:stop"); // 응답 함수 없이
    s.emit("room:create", null, null);
    await new Promise((r) => setTimeout(r, 200));
    expect(await alive()).toBe(true);
    s.close();
  });

  it("같은 닉네임이어도 토큰이 다르면 다른 사람", async () => {
    const a = client(), b = client();
    const ra = await call<{ userId: string }>(a, "session:hello", { nickname: "철수" });
    const rb = await call<{ userId: string }>(b, "session:hello", { nickname: "철수" });
    expect(ra.userId).not.toBe(rb.userId);
    a.close(); b.close();
  });

  it("사람 1 + 봇 2로 게임 한 판 끝까지 (사람은 화면이 알려주는 대로만 행동)", async () => {
    const s = client();
    let view: RoomView | null = null;
    let ended = false;
    s.on("room:state", (v: RoomView) => (view = v));
    s.on("game:event", (e: { type: string }) => { if (e.type === "gameEnded") ended = true; });

    await call(s, "session:hello", { nickname: "테스터" });
    const created = await call<{ code: string }>(s, "room:create", { settings: { rounds: 1, turnSeconds: 5 } });
    expect(created.ok).toBe(true);
    expect((await call(s, "room:addBot", { difficulty: "hard" })).ok).toBe(true);
    expect((await call(s, "room:addBot", { difficulty: "easy" })).ok).toBe(true);
    expect((await call(s, "room:start")).ok).toBe(true);

    const deadline = Date.now() + 150_000;
    while (!ended && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
      const g = view?.game;
      if (!g) continue;
      if (g.phase === "roundOver" && !g.ready.includes(view!.me)) await call(s, "game:ready");
      else if (g.can.bbung) await call(s, "game:bbung", { cards: g.can.bbung });
      else if (g.can.jokbo) await call(s, "game:jokbo");
      else if (g.can.three) await call(s, "game:three");
      else if (g.can.draw) await call(s, "game:draw");
      else if (g.can.discard) await call(s, "game:discard", { card: g.myHand[0] });
    }
    expect(ended).toBe(true);
    expect(view!.status).toBe("finished");
    expect(view!.game!.standings).toHaveLength(3);
    s.close();
  }, 160_000);

  it("게임 중 새로고침(재접속)하면 자기 자리로 돌아옴", async () => {
    const s1 = client();
    const hello = await call<{ token: string }>(s1, "session:hello", { nickname: "재접속" });
    const { code } = await call<{ code: string }>(s1, "room:create", { settings: { rounds: 1 } });
    await call(s1, "room:addBot", { difficulty: "normal" });
    await call(s1, "room:start");
    s1.close();

    const s2 = client();
    const got = new Promise<RoomView>((res) => s2.on("room:state", res));
    const again = await call<{ roomCode: string }>(s2, "session:hello", { nickname: "재접속", token: hello.token });
    expect(again.roomCode).toBe(code);
    const v = await got;
    expect(v.game?.myHand.length).toBeGreaterThan(0);
    s2.close();
  });

  it("방장만 시작/봇 추가 가능, 게임 중에는 새로 못 들어옴", async () => {
    const host = client(), guest = client(), late = client();
    await call(host, "session:hello", { nickname: "방장" });
    await call(guest, "session:hello", { nickname: "손님" });
    await call(late, "session:hello", { nickname: "지각" });
    const { code } = await call<{ code: string }>(host, "room:create");
    expect((await call(guest, "room:join", { code: code.toLowerCase() })).ok).toBe(true);
    expect((await call(guest, "room:start")).ok).toBe(false);
    expect((await call(guest, "room:addBot", { difficulty: "easy" })).ok).toBe(false);
    expect((await call(host, "room:start")).ok).toBe(true);
    expect((await call(late, "room:join", { code })).ok).toBe(false);
    host.close(); guest.close(); late.close();
  });
});
