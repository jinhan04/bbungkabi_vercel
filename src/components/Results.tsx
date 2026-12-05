"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import clsx from "clsx";
import type { RoomView } from "@shared/protocol";
import { useClient, useNames } from "@/lib/client";
import { PlayingCard } from "./PlayingCard";
import { Avatar, Button } from "./ui";

const REASON: Record<string, string> = {
  stop: "스탑",
  jokbo: "족보 완성",
  threeOfAKind: "3장 종료 선언",
  bbungOut: "뻥으로 손패 0장",
  deckEmpty: "덱 소진",
};
const JOKBO: Record<string, string> = {
  straight: "스트레이트",
  pairPairPair: "페어페어페어",
  tripleTriple: "트리플트리플",
  low: "로우",
  high: "하이",
};

/** 라운드 결과 (테이블 위에 뜨는 창) */
export function RoundResult({ view }: { view: RoomView }) {
  const g = view.game!;
  const r = g.lastResult!;
  const { send } = useClient();
  const name = useNames();
  const iAmReady = g.ready.includes(view.me);
  const isFinalDouble = view.settings.doubleFinal && r.round === g.rounds;

  // 20초 뒤 자동으로 다음 라운드 (서버와 같은 시간)
  const [left, setLeft] = useState(20);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [r.round]);

  const rows = Object.keys(r.final).sort((a, b) => r.final[a] - r.final[b]);
  const headline =
    r.reason === "stop"
      ? `${name(r.by!)} 스탑 ${r.stopFailed ? "실패! 😱" : "성공! 😎"}`
      : r.reason === "jokbo"
        ? `${name(r.by!)} 족보 완성! (${JOKBO[r.jokbo!]})`
        : r.by
          ? `${name(r.by)} · ${REASON[r.reason]}`
          : REASON[r.reason];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center">
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto bg-cream text-gray-800 rounded-t-3xl sm:rounded-3xl p-5"
      >
        <p className="text-sm font-bold text-orange-500">
          {r.round} 라운드 결과 {isFinalDouble && "· 점수 2배!"}
        </p>
        <h2 className="text-2xl font-black mt-1">{headline}</h2>

        <ul className="mt-4 space-y-2">
          {rows.map((p) => {
            const m = view.members.find((x) => x.id === p);
            const stopPenalty = r.reason === "stop" && r.stopFailed && p === r.by ? 30 : 0;
            const extra = [
              stopPenalty ? `스탑 실패 +${stopPenalty}` : "",
              r.bonus[p] ? `뻥 유도 +${r.bonus[p]}` : "",
              r.penalty[p] ? `어벙 +${r.penalty[p]}` : "",
            ].filter(Boolean);
            return (
              <li key={p} className={clsx("rounded-2xl p-3 bg-white shadow-sm", p === view.me && "ring-2 ring-orange-400")}>
                <div className="flex items-center gap-2">
                  <Avatar emoji={m?.emoji ?? "👤"} size="sm" />
                  <span className="font-black flex-1 truncate">{name(p)}</span>
                  <span className={clsx("text-2xl font-black tabular-nums", r.final[p] < 0 ? "text-sky-600" : "text-gray-800")}>
                    {r.final[p] > 0 ? `+${r.final[p]}` : r.final[p]}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1 flex-wrap">
                  {r.hands[p].map((c) => (
                    <PlayingCard key={c} card={c} size="sm" />
                  ))}
                  <span className="ml-auto text-xs text-gray-500 text-right">
                    손패 {r.base[p] - stopPenalty}점
                    {extra.length > 0 && <> · {extra.join(" · ")}</>}
                    <br />총점 {g.totals[p]}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-4">
          <Button className="w-full text-lg" disabled={iAmReady} onClick={() => send("game:ready")}>
            {iAmReady ? "다른 사람 기다리는 중..." : `다음 라운드 준비 (${left}초)`}
          </Button>
          <p className="mt-2 text-center text-xs text-gray-500">
            준비 {g.ready.length}/{view.members.filter((m) => !m.isBot && m.connected).length}명 · 시간이 지나면 자동 시작
          </p>
        </div>
      </motion.div>
    </div>
  );
}

/** 최종 결과 화면 */
export function FinalResult({ view }: { view: RoomView }) {
  const g = view.game!;
  const { send } = useClient();
  const name = useNames();
  const me = view.members.find((m) => m.id === view.me);
  const standings = g.standings ?? [];
  const MEDAL = ["🥇", "🥈", "🥉"];

  return (
    <main className="min-h-dvh bg-cream text-gray-800 px-4 py-8 flex flex-col items-center">
      <h1 className="text-4xl font-black text-orange-500">🏆 최종 결과</h1>
      <p className="mt-1 text-gray-500 font-bold">점수가 낮을수록 높은 순위!</p>

      <ol className="w-full max-w-md mt-6 space-y-2">
        {standings.map((s, i) => {
          const m = view.members.find((x) => x.id === s.player);
          return (
            <motion.li
              key={s.player}
              initial={{ x: -40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: i * 0.12 }}
              className={clsx(
                "flex items-center gap-3 rounded-2xl px-4 py-3 shadow bg-white",
                s.rank === 1 && "bg-amber-100 ring-2 ring-amber-400",
                s.player === view.me && "outline outline-2 outline-orange-400",
              )}
            >
              <span className="text-2xl w-8 text-center">{MEDAL[s.rank - 1] ?? s.rank}</span>
              <Avatar emoji={m?.emoji ?? "👤"} size="sm" />
              <span className="font-black flex-1 truncate">{name(s.player)}</span>
              <span className="text-xl font-black tabular-nums">{s.total}</span>
            </motion.li>
          );
        })}
      </ol>

      {/* 라운드별 점수 */}
      <div className="w-full max-w-md mt-6 overflow-x-auto rounded-2xl bg-white shadow">
        <table className="w-full text-sm text-center">
          <thead className="bg-orange-50">
            <tr>
              <th className="py-2 px-2 text-left">이름</th>
              {standings[0]?.rounds.map((_, i) => (
                <th key={i} className="px-2">
                  R{i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {standings.map((s) => (
              <tr key={s.player} className="border-t border-gray-100">
                <td className="py-2 px-2 text-left font-bold truncate max-w-[6rem]">{name(s.player)}</td>
                {s.rounds.map((v, i) => (
                  <td key={i} className="tabular-nums">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="w-full max-w-md mt-6 space-y-2">
        {me?.isHost ? (
          <Button className="w-full text-lg" onClick={() => send("room:start")}>
            🔁 같은 멤버로 한 판 더
          </Button>
        ) : (
          <p className="text-center text-sm font-bold text-gray-500">방장이 한 판 더 시작할 수 있어요.</p>
        )}
        <Button variant="secondary" className="w-full" onClick={() => send("room:leave")}>
          나가기
        </Button>
      </div>
    </main>
  );
}
