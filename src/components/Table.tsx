"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import clsx from "clsx";
import type { GameEvent, MemberView, RoomView } from "@shared/protocol";
import { valueOf } from "@shared/engine/cards";
import { useClient, useNames } from "@/lib/client";
import { playSound } from "@/lib/sound";
import { CardBack, PlayingCard } from "./PlayingCard";
import { Avatar, Button, Modal } from "./ui";
import { Chat } from "./Chat";
import { RulesModal } from "./Rules";
import { RoundResult } from "./Results";

/** 게임 테이블 화면 */
export function Table({ view }: { view: RoomView }) {
  const g = view.game!;
  const { send, onGameEvent, toast, clockOffset, soundOn, setSoundOn, chat } = useClient();
  const name = useNames();
  const me = view.me;
  const [selected, setSelected] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [bbungFx, setBbungFx] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rules, setRules] = useState(false);
  const [seenChat, setSeenChat] = useState(0);

  const myTurnToAct = g.actor === me;
  const hand = useMemo(() => [...g.myHand].sort((a, b) => valueOf(a) - valueOf(b)), [g.myHand]);

  // 손패나 단계가 바뀌면 선택 해제
  useEffect(() => setSelected(null), [g.phase, g.myHand.length, g.actor]);
  useEffect(() => {
    if (chatOpen) setSeenChat(chat.length);
  }, [chatOpen, chat.length]);

  // 서버 이벤트 → 효과음/애니메이션/알림
  useEffect(
    () =>
      onGameEvent((e: GameEvent) => {
        switch (e.type) {
          case "roundStarted": {
            const final = e.round === g.rounds;
            setBanner(final ? "마지막 라운드!" : `${e.round} 라운드`);
            playSound(final ? "final-round.wav" : e.round <= 4 ? `round-${e.round}.wav` : "game-start.mp3");
            setTimeout(() => setBanner(null), 1600);
            break;
          }
          case "drew":
            playSound("draw.mp3");
            break;
          case "discarded":
            playSound("submit-card.mp3");
            break;
          case "bbung":
            playSound("bbung.wav");
            setBbungFx(name(e.player));
            setTimeout(() => setBbungFx(null), 1100);
            toast(`${name(e.player)} 뻥! → ${name(e.inducer)} +30점`, "hot");
            break;
          case "bagaji":
            playSound("bagaji.wav");
            toast(`${name(e.player)} 바가지! 그 숫자 조심!`, "hot");
            break;
          case "timeout":
            toast(`⏰ ${name(e.player)} 시간 초과${e.penalty ? ` (어벙 +${e.penalty})` : ""}`);
            break;
          case "roundEnded":
            if (e.result.reason === "stop") playSound("stop.wav");
            if (e.result.reason === "jokbo") playSound("jokbo_complete.mp3");
            break;
        }
      }),
    [onGameEvent, name, toast, g.rounds],
  );

  // 남은 시간
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const remainMs = g.turnEndsAt ? Math.max(0, g.turnEndsAt - (now + clockOffset)) : null;
  const remainSec = remainMs === null ? null : Math.ceil(remainMs / 1000);
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (myTurnToAct && remainSec !== null && remainSec <= 5 && remainSec > 0 && lastTick.current !== remainSec) {
      lastTick.current = remainSec;
      playSound("tick.mp3");
    }
  }, [remainSec, myTurnToAct]);

  // 자리 배치: 나를 빼고 내 다음 사람부터 순서대로
  const players = view.members.filter((m) => m.id in g.handCounts);
  const myIdx = players.findIndex((m) => m.id === me);
  const others = myIdx >= 0 ? [...players.slice(myIdx + 1), ...players.slice(0, myIdx)] : players;
  const meMember = players.find((m) => m.id === me);

  const discard = (card: string) => send("game:discard", { card });
  const onCardTap = (card: string) => {
    if (!g.can.discard) return;
    if (selected === card) discard(card); // 두 번 누르면 바로 내기
    else setSelected(card);
  };

  const last = g.pile[g.pile.length - 1];
  const prev = g.pile.slice(-5, -1);

  const statusText = (() => {
    if (g.phase === "roundOver" || g.phase === "gameOver") return "라운드 종료";
    if (g.phase === "bbungExtra") return g.actor === me ? "뻥 성공! 1장 더 내세요" : `${name(g.actor!)} 뻥! 1장 더 내는 중`;
    if (g.actor === me) return g.phase === "draw" ? "내 차례! 뽑거나 스탑" : "낼 카드를 골라요 (두 번 누르면 바로 내기)";
    return `${name(g.currentPlayer)} 차례`;
  })();

  return (
    <main className="h-dvh flex flex-col bg-felt-dark text-white overflow-hidden">
      <RulesModal open={rules} onClose={() => setRules(false)} />

      {/* 상단 바 */}
      <header className="flex items-center justify-between px-3 py-2 bg-black/30 text-sm font-bold">
        <span className="rounded-full bg-white/10 px-3 py-1">
          🚩 {g.round}/{g.rounds} 라운드
        </span>
        <span className="text-white/60">방 {view.code}</span>
        <div className="flex gap-1">
          <IconButton onClick={() => setChatOpen(true)} label="채팅" dot={chat.length > seenChat}>
            💬
          </IconButton>
          <IconButton onClick={() => setMenuOpen(true)} label="메뉴">
            ☰
          </IconButton>
        </div>
      </header>

      {/* 상대 자리 */}
      <section className="flex justify-center gap-1.5 px-2 pt-2 flex-wrap">
        {others.map((m) => (
          <Seat key={m.id} m={m} view={view} remainMs={remainMs} />
        ))}
      </section>

      {/* 테이블 가운데 */}
      <section className="flex-1 min-h-0 flex items-center justify-center px-4">
        <div className="relative w-full max-w-sm aspect-[16/9] rounded-[48%] bg-felt border-[10px] border-wood shadow-[inset_0_0_40px_rgba(0,0,0,.45)] flex items-center justify-center gap-6">
          {/* 덱 */}
          <button
            onClick={() => g.can.draw && send("game:draw")}
            disabled={!g.can.draw}
            className={clsx("relative", g.can.draw && "animate-pulse")}
            aria-label="카드 뽑기"
          >
            <CardBack size="md" className="absolute -top-1 -left-1 opacity-60" />
            <CardBack size="md" />
            <span className="absolute -bottom-6 inset-x-0 text-center text-xs font-bold text-white/80">{g.deckLeft}장</span>
          </button>

          {/* 낸 카드 */}
          <div className="relative w-24 h-28 flex items-center justify-center">
            {prev.slice(-3).map((p, i, arr) => (
              <div key={`${p.card}-${i}`} className="absolute" style={{ transform: `translateX(${(i - arr.length) * 12}px) rotate(${(i - arr.length) * 8}deg)` }}>
                <PlayingCard card={p.card} size="md" dim />
              </div>
            ))}
            <AnimatePresence mode="popLayout">
              {last && (
                <motion.div key={g.pile.length} initial={{ scale: 1.6, y: -40, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} className="relative">
                  <PlayingCard card={last.card} size="lg" />
                </motion.div>
              )}
            </AnimatePresence>
            {last && <span className="absolute -bottom-6 inset-x-0 text-center text-xs font-bold text-white/80 truncate">{name(last.by)}</span>}
          </div>
        </div>
      </section>

      {/* 상태 */}
      <p className={clsx("text-center font-black py-2", myTurnToAct ? "text-amber-300 text-lg" : "text-white/80")}>
        {statusText}
        {myTurnToAct && remainSec !== null && <span className="ml-2 tabular-nums">{remainSec}초</span>}
      </p>

      {/* 내 자리 */}
      <section className="bg-black/25 rounded-t-3xl px-3 pt-3 pb-4">
        <div className="flex items-center gap-2 mb-2">
          {meMember && <Avatar emoji={meMember.emoji} size="sm" />}
          <span className="font-black">{meMember?.nickname}</span>
          <span className="text-sm text-white/70">총점 {g.totals[me] ?? 0}</span>
          {myTurnToAct && g.turnEndsAt && (
            <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden ml-2">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${((remainMs ?? 0) / (view.settings.turnSeconds * 1000)) * 100}%` }} />
            </div>
          )}
        </div>

        <div className="flex justify-center gap-1.5 sm:gap-2 flex-wrap min-h-[5.5rem] items-end">
          {hand.map((c) => (
            <PlayingCard key={c} card={c} size="md" selected={selected === c} onClick={g.can.discard ? () => onCardTap(c) : undefined} />
          ))}
        </div>

        {/* 행동 버튼 */}
        <div className="mt-3 flex gap-2 justify-center flex-wrap">
          {g.can.draw && (
            <Button variant="gold" className="flex-1 max-w-[10rem]" onClick={() => send("game:draw")}>
              🂠 뽑기
            </Button>
          )}
          {g.can.stop && (
            <Button variant="purple" className="flex-1 max-w-[10rem]" onClick={() => send("game:stop")}>
              ✋ 스탑
            </Button>
          )}
          {g.can.discard && (
            <Button className="flex-1 max-w-[10rem]" disabled={!selected} onClick={() => selected && discard(selected)}>
              🃏 내기
            </Button>
          )}
          {g.can.jokbo && (
            <Button variant="gold" className="flex-1 max-w-[12rem] animate-bounce" onClick={() => send("game:jokbo")}>
              ✨ 족보 완성!
            </Button>
          )}
          {g.can.three && (
            <Button variant="gold" className="flex-1 max-w-[12rem]" onClick={() => send("game:three")}>
              🎯 3장 종료 선언
            </Button>
          )}
        </div>
      </section>

      {/* 뻥 버튼: 가능할 때만 크게 */}
      <AnimatePresence>
        {g.can.bbung && (
          <motion.button
            key="bbung"
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => send("game:bbung", { cards: g.can.bbung })}
            className="fixed z-40 right-4 bottom-52 w-24 h-24 rounded-full bg-bbung text-white text-3xl font-black shadow-[0_8px_0_#a3170f,0_0_40px_rgba(255,59,48,.8)] animate-pulse"
          >
            뻥!
          </motion.button>
        )}
      </AnimatePresence>

      {/* 뻥 효과 */}
      <AnimatePresence>
        {bbungFx && (
          <motion.div
            className="fixed inset-0 z-40 flex flex-col items-center justify-center pointer-events-none"
            initial={{ opacity: 0, scale: 2 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
          >
            <span className="text-8xl font-black text-bbung drop-shadow-[0_4px_0_#fff]">뻥!</span>
            <span className="mt-2 text-2xl font-black">{bbungFx}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 라운드 배너 */}
      <AnimatePresence>
        {banner && (
          <motion.div
            className="fixed inset-x-0 top-1/3 z-40 flex justify-center pointer-events-none"
            initial={{ x: -300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 300, opacity: 0 }}
          >
            <span className="bg-amber-400 text-amber-950 text-4xl font-black px-10 py-4 rounded-2xl shadow-2xl">{banner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {g.phase === "roundOver" && g.lastResult && <RoundResult view={view} />}

      {/* 채팅 */}
      <Modal open={chatOpen} onClose={() => setChatOpen(false)} title="💬 채팅">
        <Chat className="h-80" />
      </Modal>

      {/* 메뉴 */}
      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title="메뉴">
        <div className="space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => { setMenuOpen(false); setRules(true); }}>
            📖 규칙 보기
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => setSoundOn(!soundOn)}>
            {soundOn ? "🔊 소리 끄기" : "🔇 소리 켜기"}
          </Button>
          <Button variant="danger" className="w-full" onClick={() => send("room:leave")}>
            🚪 게임 나가기 (봇이 대신 플레이)
          </Button>
        </div>
      </Modal>
    </main>
  );
}

function IconButton({ children, onClick, label, dot }: { children: React.ReactNode; onClick: () => void; label: string; dot?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} className="relative w-9 h-9 rounded-full bg-white/10 text-lg">
      {children}
      {dot && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-bbung" />}
    </button>
  );
}

/** 상대방 자리: 아바타(차례면 시간 원), 이름, 카드 수, 총점 */
function Seat({ m, view, remainMs }: { m: MemberView; view: RoomView; remainMs: number | null }) {
  const g = view.game!;
  const acting = g.actor === m.id;
  const total = view.settings.turnSeconds * 1000;
  const ratio = acting && remainMs !== null ? remainMs / total : acting ? 1 : 0;
  const count = g.handCounts[m.id] ?? 0;
  return (
    <div className={clsx("w-[5.6rem] rounded-2xl px-1.5 py-1.5 text-center transition", acting ? "bg-amber-400/20 ring-2 ring-amber-400" : "bg-black/20")}>
      <div className="relative mx-auto w-14 h-14 flex items-center justify-center">
        {acting && (
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r="26" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="4" />
            <circle cx="28" cy="28" r="26" fill="none" stroke="#fbbf24" strokeWidth="4" strokeDasharray={163} strokeDashoffset={163 * (1 - ratio)} strokeLinecap="round" />
          </svg>
        )}
        <Avatar emoji={m.emoji} size="md" dim={!m.connected} />
        {!m.isBot && !m.connected && <span className="absolute -bottom-1 -right-1 text-xs bg-gray-700 rounded-full px-1">봇</span>}
      </div>
      <p className="mt-1 text-xs font-black truncate">{m.nickname}</p>
      <div className="mt-1 flex justify-center -space-x-3">
        {Array.from({ length: Math.min(count, 6) }).map((_, i) => (
          <CardBack key={i} size="xs" />
        ))}
      </div>
      <p className="mt-1 text-[11px] text-white/70">
        {count}장 · {g.totals[m.id] ?? 0}점
      </p>
    </div>
  );
}
