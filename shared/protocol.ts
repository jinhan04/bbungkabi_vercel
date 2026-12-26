/**
 * 화면(클라이언트)과 게임 서버가 주고받는 메시지 모양.
 * 서버가 항상 "정답"을 갖고 있고, 화면은 서버가 보내준 상태를 그리기만 합니다.
 */
import type { Card } from "./engine/cards";
import type { Difficulty } from "./engine/bot";
import type { GameEvent, Phase, RoundResult, Settings, Standing } from "./engine/game";

export type { Card, Difficulty, GameEvent, Phase, RoundResult, Settings, Standing };

export type RoomSettings = Pick<Settings, "rounds" | "turnSeconds" | "doubleFinal" | "uhbbung">;

export type MemberView = {
  id: string;
  nickname: string;
  emoji: string;
  isBot: boolean;
  difficulty?: Difficulty;
  connected: boolean;
  isHost: boolean;
};

export type GameView = {
  round: number;
  rounds: number;
  phase: Phase;
  currentPlayer: string;
  actor: string | null;
  deckLeft: number;
  /** 최근에 나온 카드들 (마지막이 가장 최근) */
  pile: { by: string; card: Card }[];
  myHand: Card[];
  handCounts: Record<string, number>;
  totals: Record<string, number>;
  /** 내가 지금 할 수 있는 것 */
  can: {
    draw: boolean;
    discard: boolean;
    stop: boolean;
    jokbo: boolean;
    three: boolean;
    bbung: Card[] | null;
  };
  /** 턴이 끝나는 시각 (서버 시계 기준 ms) */
  turnEndsAt: number | null;
  /** 라운드 결과 화면에서 자동으로 다음 라운드가 시작되는 시각 (서버 시계 기준 ms) */
  nextRoundAt: number | null;
  lastResult: RoundResult | null;
  ready: string[];
  standings: Standing[] | null;
};

/** 한 판이 끝나고 받은 점수와 코인 */
export type Reward = {
  /** 점수에 반영된 판인지 (카카오 로그인 2명 이상, 3라운드 이상) */
  rated: boolean;
  ratingChange: number;
  rating: number;
  coins: number;
  /** 하루 최대치에 걸려 코인을 덜 받았는지 */
  dailyMax: boolean;
};

export type MyProfile = {
  rating: number;
  /** 랭킹에 오른 적이 없으면 null */
  rank: number | null;
  coins: number;
  games: number;
  wins: number;
  /** 코인으로 산 캐릭터 */
  characters: string[];
  recent: { rank: number; playerCount: number; rated: boolean; ratingChange: number; coins: number; at: number }[];
};

export type RankingRow = { rank: number; nickname: string; emoji: string; rating: number; games: number; wins: number; me: boolean };

export type RoomView = {
  code: string;
  me: string;
  status: "waiting" | "playing" | "finished";
  members: MemberView[];
  settings: RoomSettings;
  game: GameView | null;
  /** 끝난 판의 내 기록. 저장할 기록이 없으면(게스트 등) null */
  record: { status: "saving" | "failed" } | ({ status: "saved" } & Reward) | null;
  serverNow: number;
};

export type ChatMessage = { from: string; nickname: string; text: string; at: number; system?: boolean };

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface ClientToServer {
  "session:hello": (p: { token?: string; nickname: string; emoji: string }, ack: Ack<{ token: string; userId: string; roomCode: string | null; serverId: string; emoji: string; records: boolean }>) => void;
  "room:create": (p: { settings?: Partial<RoomSettings> }, ack: Ack<{ code: string }>) => void;
  "room:join": (p: { code: string }, ack: Ack) => void;
  "room:leave": (p: object, ack: Ack) => void;
  "room:settings": (p: Partial<RoomSettings>, ack: Ack) => void;
  "room:addBot": (p: { difficulty: Difficulty }, ack: Ack) => void;
  "room:removeBot": (p: { botId: string }, ack: Ack) => void;
  "room:start": (p: object, ack: Ack) => void;
  "game:draw": (p: object, ack: Ack) => void;
  "game:discard": (p: { card: Card }, ack: Ack) => void;
  "game:bbung": (p: { cards: Card[] }, ack: Ack) => void;
  "game:stop": (p: object, ack: Ack) => void;
  "game:jokbo": (p: object, ack: Ack) => void;
  "game:three": (p: object, ack: Ack) => void;
  "game:ready": (p: object, ack: Ack) => void;
  "profile:get": (p: object, ack: Ack<{ profile: MyProfile }>) => void;
  "profile:buy": (p: { emoji: string }, ack: Ack<{ profile: MyProfile }>) => void;
  "ranking:get": (p: object, ack: Ack<{ ranking: RankingRow[] }>) => void;
  "chat:send": (p: { text: string }, ack: Ack) => void;
}

export interface ServerToClient {
  "room:state": (view: RoomView) => void;
  "game:event": (e: GameEvent) => void;
  "chat:message": (m: ChatMessage) => void;
  /** 방에서 나가졌음 → 화면은 홈으로 */
  "room:left": () => void;
}

export const LIMITS = {
  nicknameMax: 10,
  chatMax: 100,
  chatIntervalMs: 1500,
  maxPlayers: 6,
  roundsMin: 1,
  roundsMax: 10,
  turnSecondsMin: 5,
  turnSecondsMax: 60,
};
