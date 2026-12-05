"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const http_1 = require("http");
const socket_io_1 = require("socket.io");
const room_1 = require("./room");
const auth_1 = require("./auth");
const protocol_1 = require("../shared/protocol");
/**
 * 뻥카비 게임 서버.
 * 환경변수:
 *   PORT            호스팅이 정해주는 포트 (Render 등). 없으면 4000
 *   ALLOWED_ORIGINS 접속을 허용할 화면 주소들 (쉼표로 구분)
 *   JWT_SECRET      로그인 토큰 서명용 비밀값. 없으면 서버 켤 때마다 새로 만듦 (재시작 시 게스트 재로그인)
 */
const PORT = Number(process.env.PORT) || 4000;
const ORIGINS = (process.env.ALLOWED_ORIGINS ||
    "http://localhost:3000,https://bbungkabe.com,https://www.bbungkabe.com,https://bbungkabe.vercel.app")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
// 어떤 오류가 나도 서버 전체가 꺼지지 않게 기록만 합니다.
process.on("uncaughtException", (e) => console.error("[uncaughtException]", e));
process.on("unhandledRejection", (e) => console.error("[unhandledRejection]", e));
const app = (0, express_1.default)();
app.get("/health", (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
});
const httpServer = (0, http_1.createServer)(app);
const io = new socket_io_1.Server(httpServer, {
    cors: { origin: ORIGINS, credentials: true },
    maxHttpBufferSize: 16 * 1024, // 큰 메시지 차단
});
const rooms = new Map();
const userRoom = new Map(); // 유저 → 들어가 있는 방 코드
function roomOf(userId) {
    const code = userRoom.get(userId);
    return code ? rooms.get(code) : undefined;
}
function newCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 O/0, I/1 제외
    for (;;) {
        const code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
        if (!rooms.has(code))
            return code;
    }
}
function cleanNickname(s) {
    return String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, protocol_1.LIMITS.nicknameMax);
}
function cleanEmoji(s) {
    const e = String(s ?? "").trim();
    return e && [...e].length <= 2 ? e : "🐶";
}
/** 모든 요청을 안전하게 처리하는 틀: 로그인 확인, 오류 처리, 응답 */
function handle(socket, event, fn) {
    socket.on(event, ((payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => { };
        try {
            const session = socket.data;
            if (!session.userId)
                return reply({ ok: false, error: "먼저 닉네임을 정해 주세요." });
            const p = payload && typeof payload === "object" ? payload : {};
            reply(fn(p, session));
        }
        catch (e) {
            console.error(`[${event}]`, e);
            reply({ ok: false, error: "서버 오류가 났습니다. 다시 시도해 주세요." });
        }
    }));
}
function inRoom(session, fn) {
    const room = roomOf(session.userId);
    if (!room)
        return { ok: false, error: "방에 들어가 있지 않습니다." };
    return fn(room);
}
function leaveCurrent(userId) {
    const room = roomOf(userId);
    if (!room)
        return;
    room.leave(userId);
    // 게임 중이 아니면 방 목록에서도 빠짐 (게임 중에는 다시 돌아올 수 있게 남겨둠)
    if (!room.member(userId))
        userRoom.delete(userId);
}
io.on("connection", (socket) => {
    socket.on("session:hello", (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => { };
        try {
            const nickname = cleanNickname(payload?.nickname);
            if (!nickname)
                return reply({ ok: false, error: "닉네임을 입력해 주세요." });
            const userId = (0, auth_1.verifyToken)(payload?.token) ?? `guest:${crypto.randomUUID()}`;
            const session = { userId, nickname, emoji: cleanEmoji(payload?.emoji) };
            Object.assign(socket.data, session);
            // 게임 중에 끊겼던 사람이면 자기 방으로 자동 복귀
            const room = roomOf(userId);
            if (room?.member(userId))
                room.join({ id: userId, nickname, emoji: session.emoji }, socket.id);
            else
                userRoom.delete(userId);
            reply({ ok: true, token: (0, auth_1.issueToken)(userId), userId, roomCode: room?.member(userId) ? room.code : null });
        }
        catch (e) {
            console.error("[session:hello]", e);
            reply({ ok: false, error: "서버 오류가 났습니다." });
        }
    });
    handle(socket, "room:create", (p, s) => {
        leaveCurrent(s.userId);
        const code = newCode();
        const room = new room_1.Room(code, io, { id: s.userId, nickname: s.nickname, emoji: s.emoji }, p.settings ?? {}, (r) => {
            rooms.delete(r.code);
            for (const [u, c] of userRoom)
                if (c === r.code)
                    userRoom.delete(u);
        });
        rooms.set(code, room);
        userRoom.set(s.userId, code);
        room.join({ id: s.userId, nickname: s.nickname, emoji: s.emoji }, socket.id);
        return { ok: true, code };
    });
    handle(socket, "room:join", (p, s) => {
        const code = String(p.code ?? "").trim().toUpperCase();
        const room = rooms.get(code);
        if (!room)
            return { ok: false, error: "없는 방 코드입니다." };
        if (userRoom.get(s.userId) !== code)
            leaveCurrent(s.userId);
        const r = room.join({ id: s.userId, nickname: s.nickname, emoji: s.emoji }, socket.id);
        if (r.ok)
            userRoom.set(s.userId, code);
        return r;
    });
    handle(socket, "room:leave", (_p, s) => {
        leaveCurrent(s.userId);
        return { ok: true };
    });
    handle(socket, "room:settings", (p, s) => inRoom(s, (r) => r.updateSettings(s.userId, p)));
    handle(socket, "room:addBot", (p, s) => inRoom(s, (r) => r.addBot(s.userId, p.difficulty)));
    handle(socket, "room:removeBot", (p, s) => inRoom(s, (r) => r.removeBot(s.userId, String(p.botId))));
    handle(socket, "room:start", (_p, s) => inRoom(s, (r) => r.start(s.userId)));
    handle(socket, "game:draw", (_p, s) => inRoom(s, (r) => r.act(s.userId, (g) => g.draw(s.userId))));
    handle(socket, "game:discard", (p, s) => inRoom(s, (r) => r.act(s.userId, (g) => g.discard(s.userId, String(p.card)))));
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
            const userId = socket.data.userId;
            if (userId)
                roomOf(userId)?.detach(userId, socket.id);
        }
        catch (e) {
            console.error("[disconnect]", e);
        }
    });
});
httpServer.listen(PORT, () => {
    console.log(`뻥카비 게임 서버 실행 중: 포트 ${PORT}, 허용 주소 ${ORIGINS.join(", ")}`);
});
