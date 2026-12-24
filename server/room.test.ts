import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, ChildProcess } from "child_process";
import { io, Socket } from "socket.io-client";
import type { RoomView } from "../shared/protocol";

/** 방 관리 테스트: 나가기, 방장 넘기기, 남은 시간, 빈 방 정리 */
const PORT = 4569;
const URL = `http://localhost:${PORT}`;
let server: ChildProcess;

beforeAll(async () => {
  server = spawn("node", ["dist/server/index.js"], { env: { ...process.env, PORT: String(PORT), JWT_SECRET: "test" } });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${URL}/health`)).ok) return;
    } catch {}
    await sleep(100);
  }
  throw new Error("서버가 안 켜짐");
});
afterAll(() => server?.kill());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Reply = { ok: boolean; error?: string; code?: string; token?: string; userId?: string; roomCode?: string | null };
const call = (s: Socket, ev: string, p: object = {}): Promise<Reply> => new Promise((res) => s.emit(ev, p, res));

async function join(nickname: string, token?: string) {
  const s = io(URL, { transports: ["websocket"], forceNew: true });
  const c = { s, view: null as RoomView | null, left: 0, events: [] as string[], hello: {} as Reply };
  s.on("room:state", (v: RoomView) => (c.view = v));
  s.on("room:left", () => c.left++);
  s.on("game:event", (e: { type: string }) => c.events.push(e.type));
  c.hello = await call(s, "session:hello", { nickname, token });
  return c;
}
type Player = Awaited<ReturnType<typeof join>>;

async function until(ok: () => boolean, ms = 5000) {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error("기다리던 상태가 오지 않음");
    await sleep(20);
  }
}
/** 두 사람이 게임을 시작한 상태 */
async function twoPlayers(settings: object): Promise<{ host: Player; guest: Player; code: string }> {
  const host = await join("방장"), guest = await join("손님");
  const code = (await call(host.s, "room:create", { settings })).code!;
  await call(guest.s, "room:join", { code });
  await call(host.s, "room:start");
  await until(() => !!host.view?.game && !!guest.view?.game);
  return { host, guest, code };
}
const isHost = (p: Player) => p.view!.members.find((m) => m.id === p.view!.me)!.isHost;

describe.concurrent("방 관리", () => {
  it("나가기를 누르면 화면에 나갔다고 알려주고, 새로고침해도 끌려 들어가지 않음", async () => {
    const { host, guest, code } = await twoPlayers({ rounds: 1 });
    expect((await call(guest.s, "room:leave")).ok).toBe(true);
    await until(() => guest.left === 1);
    guest.s.close();
    const back = await join("손님", guest.hello.token);
    expect(back.hello.roomCode).toBeNull();
    // 방 코드로는 자기 자리로 돌아갈 수 있음
    expect((await call(back.s, "room:join", { code })).ok).toBe(true);
    await until(() => (back.view?.game?.myHand.length ?? 0) > 0);
    host.s.close(); back.s.close();
  });

  it("게임 중 방장이 나가면 남은 사람이 방장이 되어 한 판 더 할 수 있음", async () => {
    const { host, guest } = await twoPlayers({ rounds: 1 });
    await call(host.s, "room:leave");
    await until(() => isHost(guest));
    await until(() => {
      if (guest.view!.game!.can.stop) guest.s.emit("game:stop", {}, () => {});
      return guest.view!.status === "finished";
    }, 20_000);
    // 나간 사람 이름도 결과에 남아 있음
    expect(guest.view!.members.map((m) => m.nickname)).toContain("방장");
    expect((await call(guest.s, "room:start")).ok).toBe(true);
    host.s.close(); guest.s.close();
  }, 30_000);

  it("게임 중 연결이 끊긴 방장도 게임이 끝나면 방장을 넘김", async () => {
    const { host, guest } = await twoPlayers({ rounds: 1 });
    host.s.close();
    await until(() => {
      if (guest.view!.game!.can.stop) guest.s.emit("game:stop", {}, () => {});
      return guest.view!.status === "finished";
    }, 20_000);
    await until(() => isHost(guest));
    guest.s.close();
  }, 30_000);

  it("다시 접속해도 턴 시간이 늘어나지 않음", async () => {
    const { host, guest, code } = await twoPlayers({ rounds: 1, turnSeconds: 5 });
    const actor = host.view!.game!.actor === host.view!.me ? host : guest;
    const endsAt = actor.view!.game!.turnEndsAt;
    for (let i = 0; i < 4; i++) {
      await sleep(1000);
      await call(actor.s, "room:join", { code });
      await sleep(50);
      expect(actor.view!.game!.turnEndsAt).toBe(endsAt);
    }
    await until(() => host.events.includes("timeout"), 2500);
    host.s.close(); guest.s.close();
  }, 15_000);

  it("끊겼다가 돌아온 사람도 원래 남은 시간을 이어서 씀", async () => {
    const { host, guest } = await twoPlayers({ rounds: 1, turnSeconds: 20 });
    const [actor, other] = host.view!.game!.actor === host.view!.me ? [host, guest] : [guest, host];
    const endsAt = other.view!.game!.turnEndsAt;
    actor.s.close();
    await until(() => other.view!.game!.turnEndsAt === null);
    const back = await join("복귀", actor.hello.token);
    await until(() => !!back.view);
    expect(back.view!.game!.turnEndsAt).toBe(endsAt);
    back.s.close(); other.s.close();
  });

  it("한 사람이 준비를 눌러도 다음 라운드 시각은 그대로, 20초 안에 시작", async () => {
    const { host, guest } = await twoPlayers({ rounds: 2 });
    const actor = host.view!.game!.can.stop ? host : guest;
    await call(actor.s, "game:stop");
    await until(() => host.view!.game!.phase === "roundOver");
    const at = host.view!.game!.nextRoundAt!;
    await sleep(3000);
    await call(host.s, "game:ready");
    await until(() => host.view!.game!.ready.length === 1);
    expect(host.view!.game!.nextRoundAt).toBe(at);
    await until(() => host.view!.game!.round === 2, 19_000);
    expect(Math.abs(Date.now() - at)).toBeLessThan(1500);
    host.s.close(); guest.s.close();
  }, 30_000);

  it("접속 하나로 방을 계속 만들 수 없고, 도중에 다른 사람으로 바뀌지 않음", async () => {
    const s = await join("장난");
    let made = 0;
    for (let i = 0; i < 30; i++) {
      const again = await call(s.s, "session:hello", { nickname: "장난" });
      expect(again.userId).toBe(s.hello.userId);
      if ((await call(s.s, "room:create")).ok) made++;
    }
    expect(made).toBe(10);
    s.s.close();
  });
});
