import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import { Room } from "./room";
import { issueToken, verifyToken } from "./auth";
import { kakaoLogin } from "./kakao";
import { randomUUID } from "crypto";
import type { ClientToServer, ServerToClient } from "../shared/protocol";
import { cleanNickname } from "../shared/nickname";

/**
 * 뻥카비 게임 서버.
 * 환경변수:
 *   PORT            호스팅이 정해주는 포트 (Render 등). 없으면 4000
 *   ALLOWED_ORIGINS 접속을 허용할 화면 주소들 (쉼표로 구분)
 *   JWT_SECRET      로그인 토큰 서명용 비밀값. 없으면 서버 켤 때마다 새로 만듦 (재시작 시 게스트 재로그인)
 */

const PORT = Number(process.env.PORT) || 4000;
const ORIGINS = (process.env.ALLOWED_ORIGINS ||
  "http://localhost:3000,https://bbungkabi-vercel.vercel.app,https://bbungkabi-vercel-*.vercel.app")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/** 허용 주소 확인. "https://bbungkabi-vercel-*.vercel.app" 처럼 * 를 쓰면 Vercel 미리보기 주소도 허용 */
function originAllowed(origin: string | undefined): boolean {
  if (!origin) return false;
  return ORIGINS.some((o) =>
    o.includes("*") ? new RegExp("^" + o.split("*").map((x) => x.replace(/[.?+^$|()[\]{}\\]/g, "\\$&")).join("[a-z0-9-]+") + "$").test(origin) : o === origin,
  );
}

// 어떤 오류가 나도 서버 전체가 꺼지지 않게 기록만 합니다.
process.on("uncaughtException", (e) => console.error("[uncaughtException]", e));
process.on("unhandledRejection", (e) => console.error("[unhandledRejection]", e));

const app = express();
// 화면(다른 주소)에서 HTTP로 부르는 주소들도 허용
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (originAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin!);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  }
  if (req.method === "OPTIONS") return void res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "4kb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

// 카카오 로그인: 화면이 받은 인가 코드를 넘기면, 카카오에 확인하고 우리 토큰을 돌려줌
app.post("/auth/kakao", async (req, res) => {
  try {
    const { code, redirectUri } = req.body ?? {};
    const okUri = typeof redirectUri === "string" && redirectUri.endsWith("/auth/kakao") && originAllowed(redirectUri.slice(0, -"/auth/kakao".length));
    if (typeof code !== "string" || !okUri) {
      return void res.status(400).json({ ok: false, error: "잘못된 요청입니다." });
    }
    const kakaoId = await kakaoLogin(code, redirectUri);
    res.json({ ok: true, token: issueToken(`kakao:${kakaoId}`) });
  } catch (e) {
    console.error("[auth/kakao]", e);
    res.status(400).json({ ok: false, error: "카카오 로그인에 실패했습니다. 다시 시도해 주세요." });
  }
});

const httpServer = createServer(app);
const io = new Server<ClientToServer, ServerToClient>(httpServer, {
  cors: { origin: (origin, cb) => cb(null, originAllowed(origin)), credentials: true },
  maxHttpBufferSize: 16 * 1024, // 큰 메시지 차단
});

/** 서버를 켤 때마다 바뀌는 값. 화면이 "서버가 다시 켜졌는지" 알 수 있게 알려줌 */
const SERVER_ID = randomUUID();
// 무료 서버가 버틸 수 있게 방 수를 제한
const MAX_ROOMS = 300;
const CREATE_LIMIT = 10; // 한 접속이 1분에 만들 수 있는 방 수
const CREATE_WINDOW_MS = 60_000;

type Session = { userId: string; nickname: string; emoji: string };
const rooms = new Map<string, Room>();
const userRoom = new Map<string, string>(); // 유저 → 들어가 있는 방 코드

function roomOf(userId: string): Room | undefined {
  const code = userRoom.get(userId);
  return code ? rooms.get(code) : undefined;
}

function newCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 O/0, I/1 제외
  for (;;) {
    const code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
    if (!rooms.has(code)) return code;
  }
}

function cleanEmoji(s: unknown): string {
  const e = String(s ?? "").trim();
  return e && [...e].length <= 2 ? e : "🐶";
}

type Reply = { ok: true; [k: string]: unknown } | { ok: false; error: string };

/** 모든 요청을 안전하게 처리하는 틀: 로그인 확인, 오류 처리, 응답 */
function handle(
  socket: Socket<ClientToServer, ServerToClient>,
  event: keyof ClientToServer,
  fn: (payload: Record<string, unknown>, session: Session) => Reply,
) {
  socket.on(event, ((payload: unknown, ack: unknown) => {
    const reply = typeof ack === "function" ? (ack as (r: Reply) => void) : () => {};
    try {
      const session = socket.data as Session;
      if (!session.userId) return reply({ ok: false, error: "먼저 닉네임을 정해 주세요." });
      const p = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      reply(fn(p, session));
    } catch (e) {
      console.error(`[${event}]`, e);
      reply({ ok: false, error: "서버 오류가 났습니다. 다시 시도해 주세요." });
    }
  }) as never);
}

function inRoom(session: Session, fn: (room: Room) => Reply): Reply {
  const room = roomOf(session.userId);
  if (!room) return { ok: false, error: "방에 들어가 있지 않습니다." };
  return fn(room);
}

function leaveCurrent(userId: string) {
  const room = roomOf(userId);
  if (!room) return;
  room.leave(userId);
  // 스스로 나갔으면 자동으로 끌려 들어가지 않음. 게임 중이던 방은 방 코드로 다시 들어가면 자기 자리로 돌아감
  userRoom.delete(userId);
}

io.on("connection", (socket) => {
  let createdAt: number[] = []; // 최근에 방을 만든 시각들

  socket.on("session:hello", (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};
    try {
      const nickname = cleanNickname(payload?.nickname);
      if (!nickname) return reply({ ok: false, error: "닉네임을 입력해 주세요." });
      // 접속 하나는 한 사람으로 고정 (도중에 다른 사람으로 바뀌면 예전 자리가 주인 없이 남음)
      const userId = (socket.data as Partial<Session>).userId ?? verifyToken(payload?.token) ?? `guest:${randomUUID()}`;
      const session: Session = { userId, nickname, emoji: cleanEmoji(payload?.emoji) };
      Object.assign(socket.data, session);

      // 게임 중에 끊겼던 사람이면 자기 방으로 자동 복귀
      const room = roomOf(userId);
      if (room?.member(userId)) room.join({ id: userId, nickname, emoji: session.emoji }, socket.id);
      else userRoom.delete(userId);

      reply({ ok: true, token: issueToken(userId), userId, roomCode: room?.member(userId) ? room.code : null, serverId: SERVER_ID });
    } catch (e) {
      console.error("[session:hello]", e);
      reply({ ok: false, error: "서버 오류가 났습니다." });
    }
  });

  handle(socket, "room:create", (p, s) => {
    const now = Date.now();
    createdAt = createdAt.filter((t) => now - t < CREATE_WINDOW_MS);
    if (createdAt.length >= CREATE_LIMIT) return { ok: false, error: "방을 너무 자주 만들었어요. 1분 뒤에 다시 해 주세요." };
    if (rooms.size >= MAX_ROOMS) return { ok: false, error: "지금 방이 너무 많아요. 잠시 후 다시 해 주세요." };
    createdAt.push(now);
    leaveCurrent(s.userId);
    const code = newCode();
    const room = new Room(code, io, { id: s.userId, nickname: s.nickname, emoji: s.emoji },
      (p.settings as object) ?? {}, (r) => {
        rooms.delete(r.code);
        for (const [u, c] of userRoom) if (c === r.code) userRoom.delete(u);
      });
    rooms.set(code, room);
    userRoom.set(s.userId, code);
    room.join({ id: s.userId, nickname: s.nickname, emoji: s.emoji }, socket.id);
    return { ok: true, code };
  });

  handle(socket, "room:join", (p, s) => {
    const code = String(p.code ?? "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return { ok: false, error: "없는 방 코드입니다." };
    if (userRoom.get(s.userId) !== code) leaveCurrent(s.userId);
    const r = room.join({ id: s.userId, nickname: s.nickname, emoji: s.emoji }, socket.id);
    if (r.ok) userRoom.set(s.userId, code);
    return r;
  });

  handle(socket, "room:leave", (_p, s) => {
    leaveCurrent(s.userId);
    return { ok: true };
  });

  handle(socket, "room:settings", (p, s) => inRoom(s, (r) => r.updateSettings(s.userId, p)));
  handle(socket, "room:addBot", (p, s) => inRoom(s, (r) => r.addBot(s.userId, p.difficulty as never)));
  handle(socket, "room:removeBot", (p, s) => inRoom(s, (r) => r.removeBot(s.userId, String(p.botId))));
  handle(socket, "room:start", (_p, s) => inRoom(s, (r) => r.start(s.userId)));

  handle(socket, "game:draw", (_p, s) => inRoom(s, (r) => r.act(s.userId, (g) => g.draw(s.userId))));
  handle(socket, "game:discard", (p, s) =>
    inRoom(s, (r) => r.act(s.userId, (g) => g.discard(s.userId, String(p.card)))));
  handle(socket, "game:bbung", (p, s) => {
    const cards = Array.isArray(p.cards) ? p.cards.map(String) : [];
    return inRoom(s, (r) => r.act(s.userId, (g) => g.bbung(s.userId, cards)));
  });
  handle(socket, "game:stop", (_p, s) => inRoom(s, (r) => r.act(s.userId, (g) => g.stop(s.userId))));
  handle(socket, "game:jokbo", (_p, s) => inRoom(s, (r) => r.act(s.userId, (g) => g.declareJokbo(s.userId))));
  handle(socket, "game:three", (_p, s) => inRoom(s, (r) => r.act(s.userId, (g) => g.declareThree(s.userId))));
  handle(socket, "game:ready", (_p, s) => inRoom(s, (r) => r.markReady(s.userId)));
  handle(socket, "chat:send", (p, s) => inRoom(s, (r) => r.chat(s.userId, String(p.text ?? ""))));

  socket.on("disconnect", () => {
    try {
      const userId = (socket.data as Session).userId;
      if (userId) roomOf(userId)?.detach(userId, socket.id);
    } catch (e) {
      console.error("[disconnect]", e);
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`뻥카비 게임 서버 실행 중: 포트 ${PORT}, 허용 주소 ${ORIGINS.join(", ")}`);
});
