"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import clsx from "clsx";
import type { Difficulty, RoomSettings, RoomView } from "@shared/protocol";
import { useClient } from "@/lib/client";
import { ArrowLeft, BookOpen, Bot, Crown, Link, MessageCircle, Minus, Play, Plus, QrCode, Settings, Users, X } from "lucide-react";
import { Avatar, Button, Panel } from "./ui";
import { Chat } from "./Chat";
import { RulesModal } from "./Rules";

const DIFF_LABEL: Record<Difficulty, string> = { easy: "쉬움", normal: "보통", hard: "어려움" };

export function Lobby({ view }: { view: RoomView }) {
  const { send, toast } = useClient();
  const [showQr, setShowQr] = useState(false);
  const [rules, setRules] = useState(false);
  const me = view.members.find((m) => m.id === view.me);
  const isHost = !!me?.isHost;
  const s = view.settings;
  const full = view.members.length >= 6;
  const inviteUrl = typeof window !== "undefined" ? `${window.location.origin}/?code=${view.code}` : "";

  const set = (patch: Partial<RoomSettings>) => send("room:settings", patch);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast("초대 링크를 복사했어요!", "hot");
    } catch {
      toast(inviteUrl);
    }
  };

  return (
    <main className="min-h-dvh bg-cream text-ink px-4 pt-safe pb-36 flex flex-col items-center">
      <RulesModal open={rules} onClose={() => setRules(false)} />
      <header className="w-full max-w-2xl flex items-center justify-between pt-2">
        <button onClick={() => send("room:leave")} className="min-h-11 inline-flex items-center gap-1 pr-3 font-bold text-ink/60">
          <ArrowLeft size={20} aria-hidden /> 나가기
        </button>
        <button onClick={() => setRules(true)} className="min-h-11 inline-flex items-center gap-1.5 pl-3 font-bold text-felt">
          <BookOpen size={18} aria-hidden /> 규칙
        </button>
      </header>

      {/* 방 코드 + 초대 */}
      <Panel className="w-full max-w-2xl mt-2 p-5 text-center">
        <p className="text-sm font-bold text-ink/50">방 코드</p>
        <p className="text-5xl font-black tracking-[0.25em] text-felt tabular-nums">{view.code}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 max-w-xs mx-auto">
          <Button variant="secondary" className="text-sm" onClick={copy}>
            <Link size={16} aria-hidden /> 초대 링크
          </Button>
          <Button variant="secondary" className="text-sm" onClick={() => setShowQr(!showQr)} aria-expanded={showQr}>
            <QrCode size={16} aria-hidden /> QR 코드
          </Button>
        </div>
        {showQr && (
          <div className="mt-4 flex justify-center">
            <div className="rounded-2xl bg-white p-3 border border-ink/10">
              <QRCodeSVG value={inviteUrl} size={140} />
            </div>
          </div>
        )}
      </Panel>

      <div className="w-full max-w-2xl mt-4 grid md:grid-cols-2 gap-4">
        {/* 플레이어 */}
        <Panel className="p-4">
          <h2 className="font-black mb-3 flex items-center gap-1.5">
            <Users size={18} className="text-felt" aria-hidden /> 플레이어
            <span className="text-felt tabular-nums">{view.members.length}</span>
            <span className="text-ink/40">/ 6</span>
          </h2>
          <ul className="space-y-2">
            {view.members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-cream px-3 min-h-14">
                <Avatar emoji={m.emoji} size="sm" dim={!m.connected} />
                <span className="font-bold flex-1 min-w-0 truncate">
                  {m.nickname}
                  {m.id === view.me && <span className="text-xs text-felt"> (나)</span>}
                </span>
                {m.isHost && <Crown size={18} className="text-gold-dark shrink-0" aria-label="방장" />}
                {m.isBot && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold rounded-full bg-ink/5 px-2 py-1 shrink-0">
                    <Bot size={14} aria-hidden /> {DIFF_LABEL[m.difficulty ?? "normal"]}
                  </span>
                )}
                {!m.connected && <span className="text-xs text-ink/40 shrink-0">연결 끊김</span>}
                {isHost && m.isBot && (
                  <button
                    onClick={() => send("room:removeBot", { botId: m.id })}
                    className="-mr-2 h-11 w-11 inline-flex items-center justify-center text-ink/40 hover:text-rose-600 shrink-0"
                    aria-label={`${m.nickname} 빼기`}
                  >
                    <X size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {isHost && (
            <div className="mt-4">
              <p className="text-xs font-bold text-ink/50 mb-1.5">AI 봇 추가</p>
              <div className="grid grid-cols-3 gap-2">
                {(["easy", "normal", "hard"] as Difficulty[]).map((d) => (
                  <Button key={d} variant="secondary" className="text-sm px-2" disabled={full} onClick={() => send("room:addBot", { difficulty: d })}>
                    <Plus size={14} aria-hidden /> {DIFF_LABEL[d]}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </Panel>

        {/* 설정 */}
        <Panel className="p-4">
          <h2 className="font-black mb-1 flex items-center gap-1.5">
            <Settings size={18} className="text-felt" aria-hidden /> 게임 설정
            {!isHost && <span className="text-xs font-bold text-ink/40">(방장만 변경)</span>}
          </h2>
          <Setting label="라운드">
            <Stepper value={s.rounds} min={1} max={10} disabled={!isHost} onChange={(v) => set({ rounds: v })} suffix="라운드" />
          </Setting>
          <Setting label="턴 시간">
            <Stepper value={s.turnSeconds} min={5} max={60} step={5} disabled={!isHost} onChange={(v) => set({ turnSeconds: v })} suffix="초" />
          </Setting>
          <Setting label="마지막 라운드 점수 2배">
            <Toggle label="마지막 라운드 점수 2배" on={s.doubleFinal} disabled={!isHost} onChange={(v) => set({ doubleFinal: v })} />
          </Setting>
          <Setting label="어벙 (시간 초과 +10점)">
            <Toggle label="어벙" on={s.uhbbung} disabled={!isHost} onChange={(v) => set({ uhbbung: v })} />
          </Setting>
        </Panel>
      </div>

      <Panel className="w-full max-w-2xl mt-4 h-56 flex flex-col overflow-hidden">
        <h2 className="px-4 pt-3 font-black flex items-center gap-1.5">
          <MessageCircle size={18} className="text-felt" aria-hidden /> 채팅
        </h2>
        <Chat className="flex-1" />
      </Panel>

      {/* 아래 고정 버튼 (본문은 pb-36으로 가려지지 않게 비워둠) */}
      <div className="fixed bottom-0 inset-x-0 z-30 px-4 pt-3 pb-safe bg-cream/95 backdrop-blur border-t border-ink/10 flex justify-center">
        <div className="w-full max-w-2xl">
          {isHost ? (
            <Button className="w-full text-xl min-h-14" onClick={() => send("room:start")}>
              <Play size={22} fill="currentColor" aria-hidden /> 게임 시작
            </Button>
          ) : (
            <p className="min-h-14 flex items-center justify-center text-center font-bold text-ink/60 bg-white rounded-2xl border border-ink/10">
              방장이 시작하기를 기다리는 중...
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

function Setting({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 min-h-14 border-b border-ink/5 last:border-0">
      <span className="text-sm font-bold">{label}</span>
      {children}
    </div>
  );
}

function Stepper({
  value, min, max, step = 1, suffix, disabled, onChange,
}: { value: number; min: number; max: number; step?: number; suffix: string; disabled?: boolean; onChange: (v: number) => void }) {
  const btn = "w-11 h-11 rounded-full bg-felt/10 text-felt inline-flex items-center justify-center disabled:opacity-30 active:scale-95 transition";
  return (
    <div className="flex items-center gap-1">
      <button disabled={disabled || value <= min} onClick={() => onChange(value - step)} className={btn} aria-label="줄이기">
        <Minus size={18} />
      </button>
      <span className="w-16 text-center font-black text-sm tabular-nums">
        {value}
        {suffix}
      </span>
      <button disabled={disabled || value >= max} onClick={() => onChange(value + step)} className={btn} aria-label="늘리기">
        <Plus size={18} />
      </button>
    </div>
  );
}

function Toggle({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="h-11 px-1 inline-flex items-center disabled:opacity-60"
    >
      <span className={clsx("w-12 h-7 rounded-full p-1 transition", on ? "bg-felt" : "bg-ink/20")}>
        <span className={clsx("block w-5 h-5 rounded-full bg-white shadow transition", on && "translate-x-5")} />
      </span>
    </button>
  );
}
