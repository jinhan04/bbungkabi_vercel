import type { Server } from "socket.io";
import { Game, GameEvent, ActionResult } from "../shared/engine/game";
import { Difficulty, decideBbung, decideTurn, thinkMs } from "../shared/engine/bot";
import type {
  ChatMessage, ClientToServer, GameView, MemberView, Reward, RoomSettings, RoomView, ServerToClient,
} from "../shared/protocol";
import { LIMITS } from "../shared/protocol";
import { createDeck, shuffle } from "../shared/engine/cards";
import { hasRecords } from "./records";
import { botName } from "./botNames";

type IO = Server<ClientToServer, ServerToClient>;
type Result = { ok: true } | { ok: false; error: string };

export type Member = {
  id: string;
  nickname: string;
  emoji: string;
  isBot: boolean;
  difficulty?: Difficulty;
  sockets: Set<string>;
  lastChatAt: number;
  leaveTimer?: NodeJS.Timeout;
};

const PILE_VIEW = 8; // 화면에 보여줄 최근 카드 수
const WAITING_GRACE_MS = 15_000; // 대기실에서 새로고침 허용 시간
const EMPTY_ROOM_MS = 60_000; // 사람이 모두 떠난 방을 지우기까지
const AUTO_NEXT_ROUND_MS = 20_000; // 라운드 결과 화면에서 자동으로 다음 라운드
/** 테스트 전용 환경변수 BBK_TEST_DECK="K♠,K♥,..." → 덱 맨 위에 이 순서로 놓음 */
function testDeckTop(): string[] | null {
  const v = process.env.BBK_TEST_DECK;
  return v ? v.split(",").map((c) => c.trim()).filter(Boolean) : null;
}

// 봇이 뻥을 누르는 데 걸리는 시간 (사람도 경쟁할 수 있게 너무 빠르지 않게)
const BBUNG_REACT_MS: Record<Difficulty, [number, number]> = {
  hard: [800, 1400], normal: [1000, 1700], easy: [1200, 1900],
};
// 카드가 나온 뒤, 다음 차례가 봇이어도 최소 이만큼은 기다렸다가 뽑음 (사람이 뻥을 누를 시간)
export const BBUNG_WINDOW_MS = 2000;

export const DEFAULT_ROOM_SETTINGS: RoomSettings = { rounds: 5, turnSeconds: 15, doubleFinal: true, uhbbung: false };

export function clampSettings(base: RoomSettings, s: Partial<RoomSettings>): RoomSettings {
  const num = (v: unknown, min: number, max: number, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
  return {
    rounds: num(s.rounds, LIMITS.roundsMin, LIMITS.roundsMax, base.rounds),
    turnSeconds: num(s.turnSeconds, LIMITS.turnSecondsMin, LIMITS.turnSecondsMax, base.turnSeconds),
    doubleFinal: typeof s.doubleFinal === "boolean" ? s.doubleFinal : base.doubleFinal,
    uhbbung: typeof s.uhbbung === "boolean" ? s.uhbbung : base.uhbbung,
  };
}

/** 게임방 하나. 방 안의 모든 규칙 진행은 Game(규칙 엔진)이 하고, 여기서는 사람/봇/타이머/전송을 맡습니다. */
export class Room {
  hostId: string;
  members: Member[] = [];
  settings: RoomSettings;
  status: "waiting" | "playing" | "finished" = "waiting";
  game: Game | null = null;
  ready = new Set<string>();
  /** 방금 끝난 판의 기록 저장 상태 (다음 판을 시작하면 지움) */
  record: { status: "saving" | "failed" | "saved"; rewards: Record<string, Reward> } | null = null;
  private timers: NodeJS.Timeout[] = [];
  private turnEndsAt: number | null = null;
  private nextRoundAt: number | null = null;
  /** 게임이 한 단계 진행될 때마다 1씩 늘고, 그때의 시각을 기록 (남은 시간 계산의 기준) */
  private step = 0;
  private stepStartedAt = 0;
  /** 지금 걸려 있는 타이머가 어떤 상황용인지. 상황이 그대로면 타이머를 건드리지 않음 */
  private timerKey = "";
  private emptyTimer?: NodeJS.Timeout;

  constructor(
    readonly code: string,
    private io: IO,
    host: { id: string; nickname: string; emoji: string },
    settings: Partial<RoomSettings>,
    private onEmpty: (room: Room) => void,
    private onFinish: (room: Room) => void = () => {},
  ) {
    this.hostId = host.id;
    this.settings = clampSettings(DEFAULT_ROOM_SETTINGS, settings);
  }

  get channel() {
    return `room:${this.code}`;
  }

  member(id: string) {
    return this.members.find((m) => m.id === id);
  }

  private connected(m: Member) {
    return m.isBot || m.sockets.size > 0;
  }

  // ───────── 입장 / 퇴장 ─────────

  join(user: { id: string; nickname: string; emoji: string }, socketId: string): Result {
    let m = this.member(user.id);
    if (!m) {
      if (this.status === "playing") return { ok: false, error: "이미 게임이 시작된 방입니다." };
      if (this.members.length >= LIMITS.maxPlayers) return { ok: false, error: "방이 꽉 찼습니다. (최대 6명)" };
      m = { ...user, isBot: false, sockets: new Set(), lastChatAt: 0 };
      this.members.push(m);
      this.system(`${user.nickname}님이 들어왔습니다.`);
    } else {
      m.nickname = user.nickname;
      m.emoji = user.emoji;
    }
    clearTimeout(m.leaveTimer);
    clearTimeout(this.emptyTimer);
    m.sockets.add(socketId);
    if (this.status === "finished") this.ensureHost();
    this.io.in(socketId).socketsJoin(this.channel);
    this.sync();
    return { ok: true };
  }

  /** 소켓 연결이 끊김 (새로고침, 앱 전환 등) */
  detach(userId: string, socketId: string) {
    const m = this.member(userId);
    if (!m) return;
    m.sockets.delete(socketId);
    if (m.sockets.size > 0) return;
    if (this.status === "waiting") {
      m.leaveTimer = setTimeout(() => this.remove(userId), WAITING_GRACE_MS);
    } else if (this.status === "finished") {
      // 새로고침일 수 있으니 잠시 기다렸다가 방장을 넘김
      m.leaveTimer = setTimeout(() => {
        this.ensureHost();
        this.sync();
      }, WAITING_GRACE_MS);
    } else {
      this.system(`${m.nickname}님 연결이 끊겨 봇이 대신 플레이합니다.`);
    }
    this.checkEmpty();
    this.sync();
  }

  /** 스스로 나가기 */
  leave(userId: string) {
    const m = this.member(userId);
    if (!m) return;
    clearTimeout(m.leaveTimer);
    for (const s of m.sockets) {
      this.io.in(s).socketsLeave(this.channel);
      this.io.to(s).emit("room:left"); // 화면을 홈으로 돌려보냄
    }
    m.sockets.clear();
    if (this.status !== "waiting") {
      // 결과 화면에서 이름이 사라지지 않게 명단에는 남겨둠 (다음 판을 시작할 때 정리)
      this.system(this.status === "playing" ? `${m.nickname}님이 나가서 봇이 대신 플레이합니다.` : `${m.nickname}님이 나갔습니다.`);
      this.ensureHost();
      this.checkEmpty();
      this.sync();
    } else {
      this.remove(userId);
    }
  }

  private remove(userId: string) {
    const m = this.member(userId);
    if (!m) return;
    this.members = this.members.filter((x) => x !== m);
    this.ready.delete(userId);
    if (!m.isBot) this.system(`${m.nickname}님이 나갔습니다.`);
    if (this.hostId === userId) this.ensureHost();
    this.checkEmpty();
    this.sync();
  }

  /** 방장이 자리에 없으면 접속 중인 다음 사람에게 방장을 넘김 */
  private ensureHost() {
    const host = this.member(this.hostId);
    if (host && host.sockets.size > 0) return;
    const humans = this.members.filter((x) => !x.isBot && x !== host);
    const next = humans.find((x) => x.sockets.size > 0) ?? (host ? undefined : humans[0]);
    if (!next) return;
    this.hostId = next.id;
    this.system(`${next.nickname}님이 방장이 되었습니다.`);
  }

  private checkEmpty() {
    const humansOnline = this.members.some((m) => !m.isBot && m.sockets.size > 0);
    if (humansOnline) return;
    clearTimeout(this.emptyTimer);
    this.emptyTimer = setTimeout(() => this.destroy(), this.members.some((m) => !m.isBot) ? EMPTY_ROOM_MS : 0);
  }

  destroy() {
    this.clearTimers();
    clearTimeout(this.emptyTimer);
    for (const m of this.members) clearTimeout(m.leaveTimer);
    this.onEmpty(this);
  }

  // ───────── 방장 기능 ─────────

  private hostOnly(userId: string): Result | null {
    return userId === this.hostId ? null : { ok: false, error: "방장만 할 수 있습니다." };
  }

  updateSettings(userId: string, s: Partial<RoomSettings>): Result {
    const denied = this.hostOnly(userId);
    if (denied) return denied;
    if (this.status === "playing") return { ok: false, error: "게임 중에는 바꿀 수 없습니다." };
    this.settings = clampSettings(this.settings, s);
    this.sync();
    return { ok: true };
  }

  addBot(userId: string, difficulty: Difficulty): Result {
    const denied = this.hostOnly(userId);
    if (denied) return denied;
    if (this.status === "playing") return { ok: false, error: "게임 중에는 봇을 추가할 수 없습니다." };
    if (this.members.length >= LIMITS.maxPlayers) return { ok: false, error: "방이 꽉 찼습니다. (최대 6명)" };
    if (!["easy", "normal", "hard"].includes(difficulty)) difficulty = "normal";
    const nickname = botName(new Set(this.members.map((m) => m.nickname)));
    this.members.push({
      id: `bot:${Math.random().toString(36).slice(2, 10)}`,
      nickname, emoji: "🤖", isBot: true, difficulty, sockets: new Set(), lastChatAt: 0,
    });
    this.sync();
    return { ok: true };
  }

  removeBot(userId: string, botId: string): Result {
    const denied = this.hostOnly(userId);
    if (denied) return denied;
    if (this.status === "playing") return { ok: false, error: "게임 중에는 봇을 뺄 수 없습니다." };
    if (!this.member(botId)?.isBot) return { ok: false, error: "봇이 아닙니다." };
    this.remove(botId);
    return { ok: true };
  }

  start(userId: string): Result {
    const denied = this.hostOnly(userId);
    if (denied) return denied;
    if (this.status === "playing") return { ok: false, error: "이미 게임 중입니다." };
    // 지난 게임에서 나간 사람 정리
    this.members = this.members.filter((m) => m.isBot || m.sockets.size > 0);
    if (this.members.length < 1) return { ok: false, error: "플레이어가 없습니다." };
    this.game = new Game(this.members.map((m) => m.id), {
      rounds: this.settings.rounds,
      turnSeconds: this.settings.turnSeconds,
      doubleFinal: this.settings.doubleFinal,
      uhbbung: this.settings.uhbbung,
    });
    const top = testDeckTop();
    if (top) {
      // 테스트 전용: 덱 맨 위 카드를 정해 둠 (실제 서버에는 이 환경변수를 넣지 않음)
      this.game.makeDeck = () => [...top, ...shuffle(createDeck().filter((c) => !top.includes(c)), Math.random)];
    }
    this.status = "playing";
    this.ready.clear();
    this.record = null;
    this.emit(this.game.startRound());
    return { ok: true };
  }

  // ───────── 게임 행동 ─────────

  act(userId: string, fn: (g: Game) => ActionResult): Result {
    if (!this.game || this.status !== "playing") return { ok: false, error: "게임 중이 아닙니다." };
    const r = fn(this.game);
    if (!r.ok) return r;
    this.emit(r);
    return { ok: true };
  }

  markReady(userId: string): Result {
    if (!this.game || this.game.phase !== "roundOver") return { ok: false, error: "지금은 준비할 수 없습니다." };
    this.ready.add(userId);
    const humans = this.members.filter((m) => !m.isBot && m.sockets.size > 0);
    if (humans.every((m) => this.ready.has(m.id))) this.nextRound();
    else this.sync();
    return { ok: true };
  }

  private nextRound() {
    if (!this.game || this.game.phase !== "roundOver") return;
    this.ready.clear();
    this.emit(this.game.startRound());
  }

  chat(userId: string, text: string): Result {
    const m = this.member(userId);
    if (!m) return { ok: false, error: "방에 없습니다." };
    const clean = String(text ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, LIMITS.chatMax);
    if (!clean) return { ok: false, error: "내용을 입력하세요." };
    const now = Date.now();
    if (now - m.lastChatAt < LIMITS.chatIntervalMs) return { ok: false, error: "너무 빨라요. 잠시 후 다시 보내 주세요." };
    m.lastChatAt = now;
    this.io.to(this.channel).emit("chat:message", { from: m.id, nickname: m.nickname, text: clean, at: now });
    return { ok: true };
  }

  private system(text: string) {
    const msg: ChatMessage = { from: "system", nickname: "알림", text, at: Date.now(), system: true };
    this.io.to(this.channel).emit("chat:message", msg);
  }

  private emit(r: ActionResult) {
    if (!r.ok) return;
    for (const e of r.events) this.io.to(this.channel).emit("game:event", e);
    if (r.events.some((e: GameEvent) => e.type === "gameEnded")) {
      this.status = "finished";
      this.onFinish(this);
      this.ensureHost();
    }
    this.step += 1;
    this.stepStartedAt = Date.now();
    this.sync();
  }

  // ───────── 타이머 (봇 행동, 시간 초과, 자동 진행) ─────────

  private clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    this.turnEndsAt = null;
    this.nextRoundAt = null;
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(
      setTimeout(() => {
        try {
          fn();
        } catch (e) {
          console.error(`[room ${this.code}] timer error`, e);
        }
      }, ms),
    );
  }

  /** 지금 행동할 사람이 봇이거나 자리를 비웠으면 자동으로 진행 */
  private isAuto(actor: string | null) {
    const m = actor ? this.member(actor) : undefined;
    return !m || m.isBot || m.sockets.size === 0;
  }

  /**
   * 게임이 진행됐거나, 행동할 사람이 끊김/복귀했을 때만 타이머를 새로 잡습니다.
   * 다른 사람의 입장, 새로고침, 준비 버튼으로는 남은 시간이 바뀌지 않습니다.
   */
  private schedule() {
    const g = this.game;
    const key = g && this.status === "playing" ? `${this.step}:${this.isAuto(g.actor)}` : "";
    if (key && key === this.timerKey) return;
    this.timerKey = key;
    this.clearTimers();
    if (!g || this.status !== "playing") return;

    if (g.phase === "roundOver") {
      this.nextRoundAt = this.stepStartedAt + AUTO_NEXT_ROUND_MS;
      this.later(this.nextRoundAt - Date.now(), () => this.nextRound());
      return;
    }

    // 봇의 뻥 (다음 사람이 뽑기 전까지)
    if (g.phase === "draw") {
      for (const m of this.members) {
        if (!m.isBot || !g.bbungOption(m.id)) continue;
        const [min, max] = BBUNG_REACT_MS[m.difficulty ?? "normal"];
        this.later(min + Math.random() * (max - min), () => {
          const a = decideBbung(g, m.id, m.difficulty ?? "normal", Math.random);
          if (a?.type === "bbung") this.act(m.id, (gg) => gg.bbung(m.id, a.cards));
        });
      }
    }

    const actor = g.actor;
    if (!actor) return;
    const m = this.member(actor);
    if (this.isAuto(actor)) {
      const diff = m?.difficulty ?? "normal";
      const think = thinkMs(diff, Math.random);
      const delay = g.phase === "draw" && g.lastPlayed ? Math.max(think, BBUNG_WINDOW_MS) : think;
      this.later(delay, () => {
        const a = decideTurn(g, actor, diff, Math.random, !!m?.isBot);
        if (!a) return;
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
    } else {
      this.turnEndsAt = this.stepStartedAt + this.settings.turnSeconds * 1000;
      this.later(Math.max(0, this.turnEndsAt - Date.now()), () => this.act(actor, (gg) => gg.timeout()));
    }
  }

  // ───────── 화면으로 상태 보내기 ─────────

  /** 필요하면 타이머를 잡고, 사람마다 자기 손패가 담긴 상태를 보냅니다. */
  sync() {
    this.schedule();
    for (const m of this.members) {
      if (m.isBot || m.sockets.size === 0) continue;
      const view = this.view(m.id);
      for (const s of m.sockets) this.io.to(s).emit("room:state", view);
    }
  }

  view(me: string): RoomView {
    const members: MemberView[] = this.members.map((m) => ({
      id: m.id, nickname: m.nickname, emoji: m.emoji, isBot: m.isBot,
      difficulty: m.difficulty, connected: this.connected(m), isHost: m.id === this.hostId,
    }));
    return {
      code: this.code, me, status: this.status, members, settings: this.settings,
      game: this.gameView(me), record: this.recordView(me), serverNow: Date.now(),
    };
  }

  private recordView(me: string): RoomView["record"] {
    const r = this.record;
    if (!r || !hasRecords(me) || !this.game?.players.includes(me)) return null;
    if (r.status !== "saved") return { status: r.status };
    return r.rewards[me] ? { status: "saved", ...r.rewards[me] } : null;
  }

  private gameView(me: string): GameView | null {
    const g = this.game;
    if (!g) return null;
    const inGame = g.players.includes(me);
    const handCounts: Record<string, number> = {};
    for (const p of g.players) handCounts[p] = g.hands[p]?.length ?? 0;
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
      nextRoundAt: this.nextRoundAt,
      lastResult: g.history[g.history.length - 1] ?? null,
      ready: [...this.ready],
      standings: g.phase === "gameOver" ? g.standings() : null,
    };
  }
}
