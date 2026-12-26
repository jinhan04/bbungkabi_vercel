"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import clsx from "clsx";
import type { RoomView } from "@shared/protocol";
import { useClient, useNames } from "@/lib/client";
import { PlayingCard } from "./PlayingCard";
import { Coins, RotateCcw, Trophy } from "lucide-react";
import { RatingChange, TierBadge } from "./Profile";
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
export function RoundResult({ view, onShowFinal }: { view: RoomView; onShowFinal: () => void }) {
  const g = view.game!;
  const r = g.lastResult!;
  const { send, clockOffset } = useClient();
  const name = useNames();
  const gameOver = g.phase === "gameOver";
  const iAmReady = g.ready.includes(view.me);
  const isFinalDouble = view.settings.doubleFinal && r.round === g.rounds;

  // 자동으로 다음 라운드가 시작되기까지 남은 시간 (서버가 알려준 시각 기준)
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = g.nextRoundAt ? Math.max(0, Math.ceil((g.nextRoundAt - (now + clockOffset)) / 1000)) : 0;

  const rows = Object.keys(r.final).sort((a, b) => r.final[a] - r.final[b]);
  const headline =
    r.reason === "stop"
      ? `${name(r.by!)} 스탑 ${r.stopFailed ? "실패!" : "성공!"}`
      : r.reason === "jokbo"
        ? `${name(r.by!)} 족보 완성! (${JOKBO[r.jokbo!]})`
        : r.by
          ? `${name(r.by)} · ${REASON[r.reason]}`
          : REASON[r.reason];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
      <motion.div
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-cream text-ink rounded-t-3xl sm:rounded-3xl"
      >
        {/* 제목 */}
        <div className="px-5 pt-5 pb-3 border-b border-ink/10">
          <p className="text-sm font-bold text-felt">
            {r.round} 라운드 결과 {isFinalDouble && <span className="text-gold-dark">· 점수 2배!</span>}
          </p>
          <h2 className="text-2xl font-black mt-0.5">{headline}</h2>
        </div>

        {/* 점수 목록: 이 부분만 스크롤 */}
        <ul className="flex-1 min-h-0 overflow-y-auto px-5 py-3 space-y-2">
          {rows.map((p) => {
            const m = view.members.find((x) => x.id === p);
            const stopPenalty = r.reason === "stop" && r.stopFailed && p === r.by ? 30 : 0;
            const extra = [
              stopPenalty ? `스탑 실패 +${stopPenalty}` : "",
              r.bonus[p] ? `뻥 유도 +${r.bonus[p]}` : "",
              r.penalty[p] ? `어벙 +${r.penalty[p]}` : "",
            ].filter(Boolean);
            return (
              <li key={p} className={clsx("rounded-2xl p-3 bg-white border border-ink/5 shadow-sm", p === view.me && "ring-2 ring-felt")}>
                <div className="flex items-center gap-2">
                  <Avatar emoji={m?.emoji ?? "👤"} size="sm" />
                  <span className="font-black flex-1 min-w-0 truncate">{name(p)}</span>
                  <span className={clsx("text-2xl font-black tabular-nums", r.final[p] < 0 ? "text-sky-700" : "text-ink")}>
                    {r.final[p] > 0 ? `+${r.final[p]}` : r.final[p]}
                  </span>
                </div>
                <div className="mt-2 flex gap-1 flex-wrap">
                  {r.hands[p].map((c) => (
                    <PlayingCard key={c} card={c} size="sm" />
                  ))}
                </div>
                <p className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-ink/60">
                  <span>손패 {r.base[p] - stopPenalty}점</span>
                  {extra.map((x) => (
                    <span key={x} className="font-bold text-rose-700">
                      {x}
                    </span>
                  ))}
                  <span className="ml-auto font-bold text-ink">총점 {g.totals[p]}</span>
                </p>
              </li>
            );
          })}
        </ul>

        {/* 버튼: 항상 아래에 보임 */}
        <div className="px-5 pt-3 pb-safe border-t border-ink/10">
          {gameOver ? (
            <Button className="w-full text-lg" onClick={onShowFinal}>
              <Trophy size={20} aria-hidden /> 최종 결과 보기
            </Button>
          ) : (
            <>
              <Button className="w-full text-lg" disabled={iAmReady} onClick={() => send("game:ready")}>
                {iAmReady ? `다른 사람 기다리는 중... (${left}초)` : `다음 라운드 준비 (${left}초)`}
              </Button>
              <p className="mt-2 text-center text-xs text-ink/60">
                준비 {g.ready.length}/{view.members.filter((m) => !m.isBot && m.connected).length}명 · 시간이 지나면 자동 시작
              </p>
            </>
          )}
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
  const MEDAL = ["bg-gold text-amber-950", "bg-slate-300 text-slate-800", "bg-amber-700 text-white"];

  return (
    <main className="min-h-dvh bg-cream text-ink px-4 pt-10 pb-safe flex flex-col items-center">
      <div className="w-16 h-16 rounded-full bg-gold/20 flex items-center justify-center">
        <Trophy size={34} className="text-gold-dark" aria-hidden />
      </div>
      <h1 className="mt-3 text-4xl font-black text-felt">최종 결과</h1>
      <p className="mt-1 text-ink/60 font-bold">점수가 낮을수록 높은 순위!</p>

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
                "flex items-center gap-3 rounded-2xl px-4 min-h-16 shadow-sm border border-ink/5 bg-white",
                s.rank === 1 && "bg-gold/15 border-gold",
                s.player === view.me && "ring-2 ring-felt",
              )}
            >
              <span className={clsx("w-8 h-8 rounded-full flex items-center justify-center font-black text-sm shrink-0", MEDAL[s.rank - 1] ?? "bg-ink/10 text-ink")}>
                {s.rank}
              </span>
              <Avatar emoji={m?.emoji ?? "👤"} size="sm" />
              <span className="font-black flex-1 min-w-0 truncate">{name(s.player)}</span>
              <span className="text-xl font-black tabular-nums">{s.total}</span>
            </motion.li>
          );
        })}
      </ol>

      {view.record && <MyReward record={view.record} />}

      {/* 라운드별 점수 */}
      <div className="w-full max-w-md mt-6 overflow-x-auto rounded-2xl bg-white shadow-sm border border-ink/5">
        <table className="w-full text-sm text-center">
          <thead className="bg-felt/10 text-felt-dark">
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
              <tr key={s.player} className="border-t border-ink/5">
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

      <div className="w-full max-w-md mt-6 mb-4 space-y-2">
        {me?.isHost ? (
          <Button className="w-full text-lg" onClick={() => send("room:start")}>
            <RotateCcw size={20} aria-hidden /> 같은 멤버로 한 판 더
          </Button>
        ) : (
          <p className="text-center text-sm font-bold text-ink/60">방장이 한 판 더 시작할 수 있어요.</p>
        )}
        <Button variant="secondary" className="w-full" onClick={() => send("room:leave")}>
          나가기
        </Button>
      </div>
    </main>
  );
}

/** 이번 판으로 바뀐 내 점수와 코인 */
function MyReward({ record }: { record: NonNullable<RoomView["record"]> }) {
  return (
    <section aria-live="polite" className="w-full max-w-md mt-4 min-h-16 flex items-center justify-between gap-3 rounded-2xl bg-white border border-ink/5 shadow-sm px-4 py-3">
      {record.status === "saving" && <p className="text-sm font-bold text-ink/60">점수와 코인을 저장하는 중...</p>}
      {record.status === "failed" && <p className="text-sm font-bold text-rose-700">이번 판의 점수와 코인을 저장하지 못했어요.</p>}
      {record.status === "saved" && (
        <>
          <div>
            <p className="mb-1 text-xs font-bold text-ink/50">내 랭킹 점수</p>
            <div className="flex items-center gap-2 font-black">
              <TierBadge rating={record.rating} />
              <span className="tabular-nums">{record.rating}점</span>
              {record.rated && <RatingChange value={record.ratingChange} />}
            </div>
            {!record.rated && <p className="mt-1 text-xs text-ink/60">로그인한 사람 2명 이상, 3라운드 이상이면 바뀌어요.</p>}
          </div>
          <div className="text-right shrink-0">
            <p className="inline-flex items-center gap-1 font-black tabular-nums">
              <Coins size={18} className="text-gold-dark" aria-label="코인" /> +{record.coins}
            </p>
            {record.dailyMax && <p className="text-xs text-ink/60">오늘 최대치 도달</p>}
          </div>
        </>
      )}
    </section>
  );
}
