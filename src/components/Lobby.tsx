"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import clsx from "clsx";
import type { Difficulty, RoomSettings, RoomView } from "@shared/protocol";
import { useClient } from "@/lib/client";
import { Avatar, Button } from "./ui";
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
    <main className="min-h-dvh bg-cream text-gray-800 px-4 pt-6 pb-28 flex flex-col items-center">
      <RulesModal open={rules} onClose={() => setRules(false)} />
      <div className="w-full max-w-2xl flex items-center justify-between">
        <button onClick={() => send("room:leave")} className="font-bold text-gray-500">
          ← 나가기
        </button>
        <button onClick={() => setRules(true)} className="font-bold text-orange-600">
          📖 규칙
        </button>
      </div>

      {/* 방 코드 + 초대 */}
      <section className="w-full max-w-2xl mt-4 rounded-3xl bg-white shadow-xl border-4 border-orange-100 p-5 text-center">
        <p className="text-sm font-bold text-gray-400">방 코드</p>
        <p className="text-5xl font-black tracking-[0.25em] text-orange-500">{view.code}</p>
        <div className="mt-3 flex justify-center gap-2">
          <Button variant="secondary" className="text-sm py-2" onClick={copy}>
            🔗 초대 링크 복사
          </Button>
          <Button variant="secondary" className="text-sm py-2" onClick={() => setShowQr(!showQr)}>
            📱 QR
          </Button>
        </div>
        {showQr && (
          <div className="mt-3 flex justify-center">
            <QRCodeSVG value={inviteUrl} size={140} />
          </div>
        )}
      </section>

      <div className="w-full max-w-2xl mt-4 grid md:grid-cols-2 gap-4">
        {/* 플레이어 */}
        <section className="rounded-3xl bg-white shadow p-4">
          <h2 className="font-black mb-3">
            플레이어 <span className="text-orange-500">{view.members.length}</span>/6
          </h2>
          <ul className="space-y-2">
            {view.members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-orange-50 px-3 py-2">
                <Avatar emoji={m.emoji} size="sm" dim={!m.connected} />
                <span className="font-bold flex-1 truncate">
                  {m.nickname}
                  {m.id === view.me && <span className="text-xs text-orange-500"> (나)</span>}
                </span>
                {m.isHost && <span title="방장">👑</span>}
                {m.isBot && (
                  <span className="text-xs font-bold rounded-full bg-gray-200 px-2 py-0.5">
                    🤖 {DIFF_LABEL[m.difficulty ?? "normal"]}
                  </span>
                )}
                {!m.connected && <span className="text-xs text-gray-400">연결 끊김</span>}
                {isHost && m.isBot && (
                  <button onClick={() => send("room:removeBot", { botId: m.id })} className="text-gray-400 px-1" aria-label="봇 빼기">
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
          {isHost && (
            <div className="mt-3">
              <p className="text-xs font-bold text-gray-400 mb-1">AI 봇 추가</p>
              <div className="grid grid-cols-3 gap-2">
                {(["easy", "normal", "hard"] as Difficulty[]).map((d) => (
                  <Button key={d} variant="secondary" className="text-sm py-2" disabled={full} onClick={() => send("room:addBot", { difficulty: d })}>
                    {DIFF_LABEL[d]}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 설정 */}
        <section className="rounded-3xl bg-white shadow p-4">
          <h2 className="font-black mb-3">게임 설정 {!isHost && <span className="text-xs text-gray-400">(방장만 변경)</span>}</h2>
          <Setting label="라운드">
            <Stepper value={s.rounds} min={1} max={10} disabled={!isHost} onChange={(v) => set({ rounds: v })} suffix="라운드" />
          </Setting>
          <Setting label="턴 시간">
            <Stepper value={s.turnSeconds} min={5} max={60} step={5} disabled={!isHost} onChange={(v) => set({ turnSeconds: v })} suffix="초" />
          </Setting>
          <Setting label="마지막 라운드 점수 2배">
            <Toggle on={s.doubleFinal} disabled={!isHost} onChange={(v) => set({ doubleFinal: v })} />
          </Setting>
          <Setting label="어벙 (시간 초과 +10점)">
            <Toggle on={s.uhbbung} disabled={!isHost} onChange={(v) => set({ uhbbung: v })} />
          </Setting>
        </section>
      </div>

      <section className="w-full max-w-2xl mt-4 rounded-3xl bg-white shadow h-48 flex flex-col">
        <Chat className="flex-1" />
      </section>

      <div className="fixed bottom-0 inset-x-0 p-4 bg-gradient-to-t from-cream via-cream/90 to-transparent flex justify-center"><div className="w-full max-w-2xl">
        {isHost ? (
          <Button className="w-full text-xl py-4" onClick={() => send("room:start")}>
            게임 시작 🎮
          </Button>
        ) : (
          <p className="text-center font-bold text-gray-500 bg-white rounded-2xl py-4 shadow">방장이 시작하기를 기다리는 중...</p>
        )}
      </div></div>
    </main>
  );
}

function Setting({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
      <span className="text-sm font-bold">{label}</span>
      {children}
    </div>
  );
}

function Stepper({
  value, min, max, step = 1, suffix, disabled, onChange,
}: { value: number; min: number; max: number; step?: number; suffix: string; disabled?: boolean; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <button disabled={disabled || value <= min} onClick={() => onChange(value - step)} className="w-8 h-8 rounded-full bg-orange-100 font-black disabled:opacity-30">
        −
      </button>
      <span className="w-16 text-center font-black text-sm">
        {value}
        {suffix}
      </span>
      <button disabled={disabled || value >= max} onClick={() => onChange(value + step)} className="w-8 h-8 rounded-full bg-orange-100 font-black disabled:opacity-30">
        +
      </button>
    </div>
  );
}

function Toggle({ on, disabled, onChange }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={clsx("w-12 h-7 rounded-full p-1 transition disabled:opacity-60", on ? "bg-orange-500" : "bg-gray-300")}
      aria-pressed={on}
    >
      <span className={clsx("block w-5 h-5 rounded-full bg-white transition", on && "translate-x-5")} />
    </button>
  );
}
