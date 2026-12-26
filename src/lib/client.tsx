"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { io, Socket } from "socket.io-client";
import { MotionConfig } from "framer-motion";
import type { ChatMessage, ClientToServer, GameEvent, MyProfile, RoomView, ServerToClient } from "@shared/protocol";
import { cleanNickname } from "@shared/nickname";
import { playSound } from "./sound";

/**
 * 게임 서버와의 연결을 한곳에서 관리합니다.
 * 화면은 useClient()로 서버가 보내준 상태(view)를 읽고, send()로 행동을 보냅니다.
 */

/** 게임 서버 주소. 내 컴퓨터(localhost)에서는 로컬 서버, 그 외에는 Render 서버를 씁니다. */
const RENDER_SERVER = "https://bbungkabi-server.onrender.com";
export const SERVER_URL =
  process.env.NEXT_PUBLIC_SERVER_URL ||
  (typeof window !== "undefined" && window.location.hostname !== "localhost" ? RENDER_SERVER : "http://localhost:4000");

type Status = "idle" | "connecting" | "waking" | "online";
export type Profile = { nickname: string; emoji: string };
type Reply = { ok: boolean; error?: string; [k: string]: unknown };
export type Toast = { id: number; text: string; tone: "info" | "error" | "hot" };

type ClientState = {
  status: Status;
  /** 카카오로 로그인했는지 (브라우저에 카카오 토큰이 있는지) */
  isKakao: boolean;
  profile: Profile | null;
  saveProfile: (p: Profile) => void;
  logout: () => void;
  userId: string | null;
  view: RoomView | null;
  /** 서버에 점수·코인 기록 기능이 켜져 있는지 */
  recordsOn: boolean;
  /** 내 점수·코인·전적 (게스트이거나 아직 못 받았으면 null) */
  record: MyProfile | null;
  setRecord: (p: MyProfile) => void;
  /** 서버 시계 - 내 시계 (ms) */
  clockOffset: number;
  chat: ChatMessage[];
  send: (event: keyof ClientToServer, payload?: object) => Promise<Reply>;
  onGameEvent: (fn: (e: GameEvent) => void) => () => void;
  /** 홈 화면에 닫을 때까지 보여줄 안내 (예: 서버가 다시 켜져 게임이 끝남) */
  notice: string | null;
  clearNotice: () => void;
  toasts: Toast[];
  toast: (text: string, tone?: Toast["tone"]) => void;
  soundOn: boolean;
  setSoundOn: (on: boolean) => void;
};

const Ctx = createContext<ClientState | null>(null);

export function useClient() {
  const c = useContext(Ctx);
  if (!c) throw new Error("ClientProvider 안에서만 쓸 수 있습니다.");
  return c;
}

export const TOKEN_KEY = "bbk.token";
const LS = { token: TOKEN_KEY, profile: "bbk.profile", sound: "bbk.sound" };

export function ClientProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("idle");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [soundOn, setSoundOnState] = useState(true);
  const [isKakao, setIsKakao] = useState(false);
  const [recordsOn, setRecordsOn] = useState(false);
  const [record, setRecord] = useState<MyProfile | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const roomCodeRef = useRef<string | null>(null); // 지금 들어가 있는 방
  const serverIdRef = useRef<string | null>(null);
  const socketRef = useRef<Socket<ServerToClient, ClientToServer> | null>(null);
  const listeners = useRef(new Set<(e: GameEvent) => void>());

  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2200);
  }, []);

  // 저장된 프로필/설정 불러오기
  useEffect(() => {
    try {
      const p = localStorage.getItem(LS.profile);
      const saved = p ? (JSON.parse(p) as Profile) : null;
      if (saved && cleanNickname(saved.nickname)) setProfile(saved);
      setSoundOnState(localStorage.getItem(LS.sound) !== "off");
      setIsKakao(tokenIsKakao(localStorage.getItem(LS.token)));
    } catch {}
  }, []);

  useEffect(() => {
    (globalThis as { __bbkSound?: boolean }).__bbkSound = soundOn;
  }, [soundOn]);

  // 화면을 열자마자 서버를 깨우기 시작 (카카오 로그인하는 동안 깨어나게)
  useEffect(() => {
    fetch(`${SERVER_URL}/health`).catch(() => {});
  }, []);

  // 서버에 내 이름을 알림. 연결될 때, 그리고 연결된 채로 닉네임이나 캐릭터를 바꿨을 때 부름
  const profileRef = useRef(profile);
  const hello = useCallback((socket: Socket<ServerToClient, ClientToServer>) => {
    const p = profileRef.current;
    if (!p) return;
    socket.emit("session:hello", { token: localStorage.getItem(LS.token) ?? undefined, nickname: p.nickname, emoji: p.emoji }, (r) => {
      if (!r.ok) {
        // 연결 화면에 갇히지 않게 닉네임 화면으로 돌려보냄
        toast(r.error, "error");
        setProfile(null);
        setView(null);
        setStatus("idle");
        return;
      }
      localStorage.setItem(LS.token, r.token);
      setUserId(r.userId);
      setIsKakao(r.userId.startsWith("kakao:"));
      setRecordsOn(!!r.records);
      // 다른 계정에서 산 캐릭터처럼 쓸 수 없는 캐릭터면 서버가 정해 준 것으로 맞춤
      if (r.emoji && r.emoji !== p.emoji && profileRef.current === p) {
        const fixed = { ...p, emoji: r.emoji };
        profileRef.current = fixed;
        localStorage.setItem(LS.profile, JSON.stringify(fixed));
        setProfile(fixed);
      }
      if (!r.roomCode) {
        if (roomCodeRef.current) {
          const restarted = serverIdRef.current !== null && serverIdRef.current !== r.serverId;
          setNotice(
            restarted
              ? "서버가 다시 켜져서 하던 게임이 끝났어요. 방을 새로 만들어 주세요."
              : "연결이 끊긴 동안 방에서 빠졌어요. 방을 새로 만들거나 코드로 다시 들어가 주세요.",
          );
        }
        roomCodeRef.current = null;
        setView(null);
      }
      serverIdRef.current = r.serverId;
      setStatus("online");
    });
  }, [toast]);

  useEffect(() => {
    if (profileRef.current === profile) return;
    profileRef.current = profile;
    if (socketRef.current?.connected) hello(socketRef.current);
  }, [profile, hello]);

  // 프로필이 있으면 서버에 연결
  const hasProfile = !!profile;
  useEffect(() => {
    if (!hasProfile) return;
    setStatus("connecting");
    // 무료 서버는 잠들어 있을 수 있어서, 3초 안에 연결이 안 되면 "깨우는 중" 안내
    const wakeTimer = setTimeout(() => setStatus((s) => (s === "connecting" ? "waking" : s)), 3000);

    const socket: Socket<ServerToClient, ClientToServer> = io(SERVER_URL, {
      transports: ["websocket"],
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    socket.on("connect", () => hello(socket));
    socket.on("disconnect", () => setStatus("connecting"));
    socket.on("room:state", (v) => {
      setClockOffset(v.serverNow - Date.now());
      roomCodeRef.current = v.code;
      setNotice(null);
      setView(v);
    });
    socket.on("room:left", () => {
      roomCodeRef.current = null;
      setView(null);
    });
    socket.on("chat:message", (m) => {
      setChat((c) => [...c.slice(-80), m]);
      if (!m.system) playSound("chat.mp3");
    });
    socket.on("game:event", (e) => listeners.current.forEach((fn) => fn(e)));

    return () => {
      clearTimeout(wakeTimer);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [hasProfile, hello]);

  const send = useCallback(
    (event: keyof ClientToServer, payload: object = {}) =>
      new Promise<Reply>((resolve) => {
        const s = socketRef.current;
        if (!s?.connected) {
          toast("서버에 연결 중입니다. 잠시만 기다려 주세요.", "error");
          return resolve({ ok: false, error: "offline" });
        }
        (s.emit as (e: string, p: object, ack: (r: Reply) => void) => void)(event, payload, (r) => {
          if (!r.ok && r.error) toast(r.error, "error");
          resolve(r);
        });
      }),
    [toast],
  );

  // 접속했을 때와 판이 저장된 뒤에 내 점수·코인을 새로 받아옴
  const saved = view?.record?.status === "saved";
  useEffect(() => {
    if (status !== "online" || !recordsOn || !isKakao) return;
    let stale = false;
    socketRef.current?.emit("profile:get", {}, (r) => {
      if (r.ok && !stale) setRecord(r.profile);
    });
    return () => {
      stale = true;
    };
  }, [status, recordsOn, isKakao, saved]);

  const saveProfile = useCallback((p: Profile) => {
    localStorage.setItem(LS.profile, JSON.stringify(p));
    setProfile(p);
  }, []);

  const logout = useCallback(() => {
    socketRef.current?.emit("room:leave", {}, () => {});
    localStorage.removeItem(LS.profile);
    setProfile(null);
    setRecord(null);
    roomCodeRef.current = null;
    setView(null);
    setChat([]);
    setStatus("idle");
  }, []);

  const clearNotice = useCallback(() => setNotice(null), []);

  const setSoundOn = useCallback((on: boolean) => {
    localStorage.setItem(LS.sound, on ? "on" : "off");
    setSoundOnState(on);
  }, []);

  const onGameEvent = useCallback((fn: (e: GameEvent) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  // 방에서 나가면 채팅 비우기
  const code = view?.code;
  useEffect(() => setChat([]), [code]);

  return (
    <Ctx.Provider
      value={{
        status, isKakao, profile, saveProfile, logout, userId, recordsOn, record, setRecord, view, clockOffset, chat, send,
        onGameEvent, notice, clearNotice, toasts, toast, soundOn, setSoundOn,
      }}
    >
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </Ctx.Provider>
  );
}

function tokenIsKakao(token: string | null): boolean {
  try {
    const payload = JSON.parse(atob(token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return String(payload.sub).startsWith("kakao:");
  } catch {
    return false;
  }
}

/** 이름 찾기 도우미 */
export function useNames() {
  const { view } = useClient();
  return (id: string) => view?.members.find((m) => m.id === id)?.nickname ?? "?";
}
