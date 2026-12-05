"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Room = exports.DEFAULT_ROOM_SETTINGS = void 0;
exports.clampSettings = clampSettings;
const game_1 = require("../shared/engine/game");
const bot_1 = require("../shared/engine/bot");
const protocol_1 = require("../shared/protocol");
const botNames_1 = require("./botNames");
const PILE_VIEW = 8; // 화면에 보여줄 최근 카드 수
const WAITING_GRACE_MS = 15_000; // 대기실에서 새로고침 허용 시간
const EMPTY_ROOM_MS = 60_000; // 사람이 모두 떠난 방을 지우기까지
const AUTO_NEXT_ROUND_MS = 20_000; // 라운드 결과 화면에서 자동으로 다음 라운드
const BBUNG_REACT_MS = {
    hard: [300, 700], normal: [500, 1000], easy: [700, 1300],
};
exports.DEFAULT_ROOM_SETTINGS = { rounds: 5, turnSeconds: 15, doubleFinal: true, uhbbung: false };
function clampSettings(base, s) {
    const num = (v, min, max, d) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
    return {
        rounds: num(s.rounds, protocol_1.LIMITS.roundsMin, protocol_1.LIMITS.roundsMax, base.rounds),
        turnSeconds: num(s.turnSeconds, protocol_1.LIMITS.turnSecondsMin, protocol_1.LIMITS.turnSecondsMax, base.turnSeconds),
        doubleFinal: typeof s.doubleFinal === "boolean" ? s.doubleFinal : base.doubleFinal,
        uhbbung: typeof s.uhbbung === "boolean" ? s.uhbbung : base.uhbbung,
    };
}
/** 게임방 하나. 방 안의 모든 규칙 진행은 Game(규칙 엔진)이 하고, 여기서는 사람/봇/타이머/전송을 맡습니다. */
class Room {
    code;
    io;
    onEmpty;
    hostId;
    members = [];
    settings;
    status = "waiting";
    game = null;
    ready = new Set();
    timers = [];
    turnEndsAt = null;
    emptyTimer;
    constructor(code, io, host, settings, onEmpty) {
        this.code = code;
        this.io = io;
        this.onEmpty = onEmpty;
        this.hostId = host.id;
        this.settings = clampSettings(exports.DEFAULT_ROOM_SETTINGS, settings);
    }
    get channel() {
        return `room:${this.code}`;
    }
    member(id) {
        return this.members.find((m) => m.id === id);
    }
    connected(m) {
        return m.isBot || m.sockets.size > 0;
    }
    // ───────── 입장 / 퇴장 ─────────
    join(user, socketId) {
        let m = this.member(user.id);
        if (!m) {
            if (this.status === "playing")
                return { ok: false, error: "이미 게임이 시작된 방입니다." };
            if (this.members.length >= protocol_1.LIMITS.maxPlayers)
                return { ok: false, error: "방이 꽉 찼습니다. (최대 6명)" };
            m = { ...user, isBot: false, sockets: new Set(), lastChatAt: 0 };
            this.members.push(m);
            this.system(`${user.nickname}님이 들어왔습니다.`);
        }
        else {
            m.nickname = user.nickname;
            m.emoji = user.emoji;
        }
        clearTimeout(m.leaveTimer);
        clearTimeout(this.emptyTimer);
        m.sockets.add(socketId);
        this.io.in(socketId).socketsJoin(this.channel);
        this.sync();
        return { ok: true };
    }
    /** 소켓 연결이 끊김 (새로고침, 앱 전환 등) */
    detach(userId, socketId) {
        const m = this.member(userId);
        if (!m)
            return;
        m.sockets.delete(socketId);
        if (m.sockets.size > 0)
            return;
        if (this.status === "waiting") {
            m.leaveTimer = setTimeout(() => this.remove(userId), WAITING_GRACE_MS);
        }
        else {
            this.system(`${m.nickname}님 연결이 끊겨 봇이 대신 플레이합니다.`);
        }
        this.checkEmpty();
        this.sync();
    }
    /** 스스로 나가기 */
    leave(userId) {
        const m = this.member(userId);
        if (!m)
            return;
        for (const s of m.sockets)
            this.io.in(s).socketsLeave(this.channel);
        m.sockets.clear();
        if (this.status === "playing") {
            this.system(`${m.nickname}님이 나가서 봇이 대신 플레이합니다.`);
            this.checkEmpty();
            this.sync();
        }
        else {
            this.remove(userId);
        }
    }
    remove(userId) {
        const m = this.member(userId);
        if (!m)
            return;
        this.members = this.members.filter((x) => x !== m);
        this.ready.delete(userId);
        if (!m.isBot)
            this.system(`${m.nickname}님이 나갔습니다.`);
        if (this.hostId === userId) {
            const next = this.members.find((x) => !x.isBot && x.sockets.size > 0) ?? this.members.find((x) => !x.isBot);
            if (next) {
                this.hostId = next.id;
                this.system(`${next.nickname}님이 방장이 되었습니다.`);
            }
        }
        this.checkEmpty();
        this.sync();
    }
    checkEmpty() {
        const humansOnline = this.members.some((m) => !m.isBot && m.sockets.size > 0);
        if (humansOnline)
            return;
        clearTimeout(this.emptyTimer);
        this.emptyTimer = setTimeout(() => this.destroy(), this.members.some((m) => !m.isBot) ? EMPTY_ROOM_MS : 0);
    }
    destroy() {
        this.clearTimers();
        clearTimeout(this.emptyTimer);
        for (const m of this.members)
            clearTimeout(m.leaveTimer);
        this.onEmpty(this);
    }
    // ───────── 방장 기능 ─────────
    hostOnly(userId) {
        return userId === this.hostId ? null : { ok: false, error: "방장만 할 수 있습니다." };
    }
    updateSettings(userId, s) {
        const denied = this.hostOnly(userId);
        if (denied)
            return denied;
        if (this.status === "playing")
            return { ok: false, error: "게임 중에는 바꿀 수 없습니다." };
        this.settings = clampSettings(this.settings, s);
        this.sync();
        return { ok: true };
    }
    addBot(userId, difficulty) {
        const denied = this.hostOnly(userId);
        if (denied)
            return denied;
        if (this.status === "playing")
            return { ok: false, error: "게임 중에는 봇을 추가할 수 없습니다." };
        if (this.members.length >= protocol_1.LIMITS.maxPlayers)
            return { ok: false, error: "방이 꽉 찼습니다. (최대 6명)" };
        if (!["easy", "normal", "hard"].includes(difficulty))
            difficulty = "normal";
        const nickname = (0, botNames_1.botName)(new Set(this.members.map((m) => m.nickname)));
        this.members.push({
            id: `bot:${Math.random().toString(36).slice(2, 10)}`,
            nickname, emoji: "🤖", isBot: true, difficulty, sockets: new Set(), lastChatAt: 0,
        });
        this.sync();
        return { ok: true };
    }
    removeBot(userId, botId) {
        const denied = this.hostOnly(userId);
        if (denied)
            return denied;
        if (this.status === "playing")
            return { ok: false, error: "게임 중에는 봇을 뺄 수 없습니다." };
        if (!this.member(botId)?.isBot)
            return { ok: false, error: "봇이 아닙니다." };
        this.remove(botId);
        return { ok: true };
    }
    start(userId) {
        const denied = this.hostOnly(userId);
        if (denied)
            return denied;
        if (this.status === "playing")
            return { ok: false, error: "이미 게임 중입니다." };
        // 지난 게임에서 나간 사람 정리
        this.members = this.members.filter((m) => m.isBot || m.sockets.size > 0);
        if (this.members.length < 1)
            return { ok: false, error: "플레이어가 없습니다." };
        this.game = new game_1.Game(this.members.map((m) => m.id), {
            rounds: this.settings.rounds,
            turnSeconds: this.settings.turnSeconds,
            doubleFinal: this.settings.doubleFinal,
            uhbbung: this.settings.uhbbung,
        });
        this.status = "playing";
        this.ready.clear();
        this.emit(this.game.startRound());
        return { ok: true };
    }
    // ───────── 게임 행동 ─────────
    act(userId, fn) {
        if (!this.game || this.status !== "playing")
            return { ok: false, error: "게임 중이 아닙니다." };
        const r = fn(this.game);
        if (!r.ok)
            return r;
        this.emit(r);
        return { ok: true };
    }
    markReady(userId) {
        if (!this.game || this.game.phase !== "roundOver")
            return { ok: false, error: "지금은 준비할 수 없습니다." };
        this.ready.add(userId);
        const humans = this.members.filter((m) => !m.isBot && m.sockets.size > 0);
        if (humans.every((m) => this.ready.has(m.id)))
            this.nextRound();
        else
            this.sync();
        return { ok: true };
    }
    nextRound() {
        if (!this.game || this.game.phase !== "roundOver")
            return;
        this.ready.clear();
        this.emit(this.game.startRound());
    }
    chat(userId, text) {
        const m = this.member(userId);
        if (!m)
            return { ok: false, error: "방에 없습니다." };
        const clean = String(text ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, protocol_1.LIMITS.chatMax);
        if (!clean)
            return { ok: false, error: "내용을 입력하세요." };
        const now = Date.now();
        if (now - m.lastChatAt < protocol_1.LIMITS.chatIntervalMs)
            return { ok: false, error: "너무 빨라요. 잠시 후 다시 보내 주세요." };
        m.lastChatAt = now;
        this.io.to(this.channel).emit("chat:message", { from: m.id, nickname: m.nickname, text: clean, at: now });
        return { ok: true };
    }
    system(text) {
        const msg = { from: "system", nickname: "알림", text, at: Date.now(), system: true };
        this.io.to(this.channel).emit("chat:message", msg);
    }
    emit(r) {
        if (!r.ok)
            return;
        for (const e of r.events)
            this.io.to(this.channel).emit("game:event", e);
        if (r.events.some((e) => e.type === "gameEnded"))
            this.status = "finished";
        this.sync();
    }
    // ───────── 타이머 (봇 행동, 시간 초과, 자동 진행) ─────────
    clearTimers() {
        for (const t of this.timers)
            clearTimeout(t);
        this.timers = [];
        this.turnEndsAt = null;
    }
    later(ms, fn) {
        this.timers.push(setTimeout(() => {
            try {
                fn();
            }
            catch (e) {
                console.error(`[room ${this.code}] timer error`, e);
            }
        }, ms));
    }
    /** 상태가 바뀔 때마다 타이머를 새로 잡습니다. (이전 타이머는 모두 취소) */
    schedule() {
        this.clearTimers();
        const g = this.game;
        if (!g || this.status !== "playing")
            return;
        if (g.phase === "roundOver") {
            this.later(AUTO_NEXT_ROUND_MS, () => this.nextRound());
            return;
        }
        // 봇의 뻥 (다음 사람이 뽑기 전까지)
        if (g.phase === "draw") {
            for (const m of this.members) {
                if (!m.isBot || !g.bbungOption(m.id))
                    continue;
                const [min, max] = BBUNG_REACT_MS[m.difficulty ?? "normal"];
                this.later(min + Math.random() * (max - min), () => {
                    const a = (0, bot_1.decideBbung)(g, m.id, m.difficulty ?? "normal", Math.random);
                    if (a?.type === "bbung")
                        this.act(m.id, (gg) => gg.bbung(m.id, a.cards));
                });
            }
        }
        const actor = g.actor;
        if (!actor)
            return;
        const m = this.member(actor);
        const autoPlay = !m || m.isBot || m.sockets.size === 0;
        if (autoPlay) {
            const diff = m?.difficulty ?? "normal";
            this.later((0, bot_1.thinkMs)(diff, Math.random), () => {
                const a = (0, bot_1.decideTurn)(g, actor, diff, Math.random);
                if (!a)
                    return;
                this.act(actor, (gg) => {
                    switch (a.type) {
                        case "draw": return gg.draw(actor);
                        case "discard": return gg.discard(actor, a.card);
                        case "stop": return gg.stop(actor);
                        case "jokbo": return gg.declareJokbo(actor);
                        case "three": return gg.declareThree(actor);
                        case "bbung": return gg.bbung(actor, a.cards);
                    }
                });
            });
        }
        else {
            const ms = this.settings.turnSeconds * 1000;
            this.turnEndsAt = Date.now() + ms;
            this.later(ms, () => this.act(actor, (gg) => gg.timeout()));
        }
    }
    // ───────── 화면으로 상태 보내기 ─────────
    /** 타이머를 다시 잡고, 사람마다 자기 손패가 담긴 상태를 보냅니다. */
    sync() {
        this.schedule();
        for (const m of this.members) {
            if (m.isBot || m.sockets.size === 0)
                continue;
            const view = this.view(m.id);
            for (const s of m.sockets)
                this.io.to(s).emit("room:state", view);
        }
    }
    view(me) {
        const members = this.members.map((m) => ({
            id: m.id, nickname: m.nickname, emoji: m.emoji, isBot: m.isBot,
            difficulty: m.difficulty, connected: this.connected(m), isHost: m.id === this.hostId,
        }));
        return {
            code: this.code, me, status: this.status, members, settings: this.settings,
            game: this.gameView(me), serverNow: Date.now(),
        };
    }
    gameView(me) {
        const g = this.game;
        if (!g)
            return null;
        const inGame = g.players.includes(me);
        const handCounts = {};
        for (const p of g.players)
            handCounts[p] = g.hands[p]?.length ?? 0;
        const myTurn = g.currentPlayer === me;
        return {
            round: g.round,
            rounds: g.settings.rounds,
            phase: g.phase,
            currentPlayer: g.currentPlayer,
            actor: g.actor,
            deckLeft: g.deck.length,
            pile: g.pile.slice(-PILE_VIEW),
            myHand: inGame ? [...g.hands[me]] : [],
            handCounts,
            totals: g.totals(),
            can: {
                draw: inGame && g.phase === "draw" && myTurn,
                discard: inGame && (g.phase === "discard" ? myTurn : g.phase === "bbungExtra" && g.bbunger === me),
                stop: inGame && g.canStop(me),
                jokbo: inGame && g.canDeclareJokbo(me),
                three: inGame && g.canDeclareThree(me),
                bbung: inGame ? g.bbungOption(me) : null,
            },
            turnEndsAt: this.turnEndsAt,
            lastResult: g.history[g.history.length - 1] ?? null,
            ready: [...this.ready],
            standings: g.phase === "gameOver" ? g.standings() : null,
        };
    }
}
exports.Room = Room;
