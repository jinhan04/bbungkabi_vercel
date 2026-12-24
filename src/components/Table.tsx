"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { BbungFx, BbungFxData, pickLine } from "./BbungFx";
import clsx from "clsx";
import type { GameEvent, MemberView, RoomView } from "@shared/protocol";
import { valueOf } from "@shared/engine/cards";
import { useClient, useNames } from "@/lib/client";
import { playSound } from "@/lib/sound";
import { CardBack, PlayingCard } from "./PlayingCard";
import { Avatar, Button, IconButton, Modal } from "./ui";
import { BookOpen, Bot, Flag, Hand, Layers, LogOut, Menu, MessageCircle, Send, Sparkles, Target, Timer, Volume2, VolumeX, Zap } from "lucide-react";
import { Chat } from "./Chat";
import { RulesModal } from "./Rules";
import { RoundResult } from "./Results";

/** 게임 테이블 화면 */
export function Table({ view, onShowFinal }: { view: RoomView; onShowFinal: () => void }) {
  const g = view.game!;
  const { send, onGameEvent, toast, clockOffset, soundOn, setSoundOn, chat } = useClient();
  const name = useNames();
  const me = view.me;
  const [selected, setSelected] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [bbungFx, setBbungFx] = useState<BbungFxData | null>(null);
  const [seatFx, setSeatFx] = useState<{ id: number; bbunger: string; inducer: string } | null>(null);
  const shake = useAnimationControls();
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
            {
              const role = e.player === me ? "me" : e.inducer === me ? "victim" : "watch";
              const id = Date.now();
              setBbungFx({ id, role, bbunger: name(e.player), inducer: name(e.inducer), line: pickLine(role, name(e.player), name(e.inducer)) });
              setSeatFx({ id, bbunger: e.player, inducer: e.inducer });
              setTimeout(() => setBbungFx((f) => (f?.id === id ? null : f)), 1300);
              setTimeout(() => setSeatFx((f) => (f?.id === id ? null : f)), 2500);
              // 화면 흔들기 (당한 사람은 더 세게)
              const amp = role === "victim" ? 14 : 8;
              void shake.start({ x: [0, -amp, amp, -amp * 0.7, amp * 0.7, -amp * 0.3, 0], transition: { duration: 0.35 } });
              if (role !== "watch") navigator.vibrate?.(role === "victim" ? [120, 60, 200] : [60, 40, 60]);
            }
            break;
          case "bagaji":
            playSound("bagaji.wav");
            toast(`${name(e.player)} 바가지! 그 숫자 조심!`, "hot");
            break;
          case "timeout":
            toast(`${name(e.player)} 시간 초과${e.penalty ? ` (어벙 +${e.penalty})` : ""}`);
            break;
          case "roundEnded":
            if (e.result.reason === "stop") playSound("stop.wav");
            if (e.result.reason === "jokbo") playSound("jokbo_complete.mp3");
            break;
        }
      }),
    [onGameEvent, name, toast, g.rounds, me, shake],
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

  const leave = async () => {
    const r = await send("room:leave");
    if (r.ok) toast(`방 코드 ${view.code}를 입력하면 다시 돌아올 수 있어요`);
  };
  const discard = (card: string) => send("game:discard", { card });
  const onCardTap = (card: string) => {
    if (!g.can.discard) return;
    if (selected === card) discard(card); // 두 번 누르면 바로 내기
    else setSelected(card);
  };

  const last = g.pile[g.pile.length - 1];
  const prev = g.pile.slice(-6, -1);

  const statusText = (() => {
    if (g.phase === "roundOver" || g.phase === "gameOver") return "라운드 종료";
    if (g.phase === "bbungExtra") return g.actor === me ? "뻥 성공! 1장 더 내세요" : `${name(g.actor!)} 뻥! 1장 더 내는 중`;
    if (g.actor === me) return g.phase === "draw" ? "내 차례! 뽑거나 스탑" : "낼 카드를 골라요";
    return `${name(g.currentPlayer)} 차례`;
  })();

  const actionCount = [g.can.draw, g.can.stop, g.can.discard, g.can.jokbo, g.can.three].filter(Boolean).length;

  return (
    <motion.main animate={shake} className="h-dvh flex flex-col bg-felt-dark text-white overflow-hidden">
      <RulesModal open={rules} onClose={() => setRules(false)} />

      {/* 상단 바 */}
      <header className="pt-safe px-3 pb-2 flex items-center gap-2 bg-felt-deep/70">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 h-9 text-sm font-black">
          <Flag size={16} className="text-gold" aria-hidden />
          {g.round}/{g.rounds} 라운드
          {view.settings.doubleFinal && g.round === g.rounds && <span className="text-gold">×2</span>}
        </span>
        <span className="flex-1 text-center text-sm font-bold text-white/60 tabular-nums">방 {view.code}</span>
        <IconButton onClick={() => setChatOpen(true)} label="채팅" dot={chat.length > seenChat}>
          <MessageCircle size={20} />
        </IconButton>
        <IconButton onClick={() => setMenuOpen(true)} label="메뉴">
          <Menu size={20} />
        </IconButton>
      </header>

      {/* 상대 자리: 한 줄, 많으면 옆으로 넘김 */}
      <section className="shrink-0 px-2 pt-2">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto">
          {others.map((m) => (
            <Seat key={m.id} m={m} view={view} remainMs={remainMs} fx={seatFx?.bbunger === m.id ? "bbung" : seatFx?.inducer === m.id ? "victim" : null} />
          ))}
        </div>
      </section>

      {/* 테이블 가운데: 남는 공간만 차지 (다른 영역과 겹치지 않음) */}
      <section className="flex-1 min-h-0 px-3 py-3">
        <div className="h-full w-full max-w-md mx-auto rounded-[2.5rem] bg-felt border-[6px] border-wood shadow-[inset_0_0_40px_rgba(0,0,0,.45)] flex flex-col items-center justify-center gap-2 px-4 py-3">
          <div className="flex items-center justify-center gap-6">
            {/* 덱 */}
            <button
              onClick={() => g.can.draw && send("game:draw")}
              disabled={!g.can.draw}
              className="flex flex-col items-center gap-1.5"
              aria-label={`카드 뽑기, 남은 카드 ${g.deckLeft}장`}
            >
              <span className={clsx("relative rounded-xl", g.can.draw && "ring-4 ring-gold/80 animate-pulse")}>
                <CardBack size="lg" className="absolute top-1 left-1 opacity-50" />
                <CardBack size="lg" className="relative" />
              </span>
              <span className="text-xs font-bold text-white/80 tabular-nums">덱 {g.deckLeft}장</span>
            </button>

            {/* 낸 카드 */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="w-[4.6rem] h-[6.4rem] rounded-xl border-2 border-dashed border-white/25 flex items-center justify-center">
                <AnimatePresence mode="popLayout">
                  {last && (
                    <motion.div key={g.pile.length} initial={{ scale: 1.4, y: -30, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }}>
                      <PlayingCard card={last.card} size="lg" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <span className="text-xs font-bold text-white/80 max-w-[6rem] truncate">{last ? name(last.by) : "아직 없음"}</span>
            </div>
          </div>

          {/* 최근에 나온 카드 */}
          {prev.length > 0 && (
            <div className="flex items-center gap-1 rounded-full bg-black/20 pl-3 pr-1.5 py-1">
              <span className="text-xs font-bold text-white/70 mr-1">최근</span>
              {prev.map((p, i) => (
                <PlayingCard key={`${p.card}-${i}`} card={p.card} size="xs" />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 내 자리 */}
      <section className="shrink-0 bg-felt-deep/80 rounded-t-3xl px-3 pt-3 pb-safe">
        {/* 상태 + 남은 시간 */}
        <div className="flex items-center gap-2" aria-live="polite">
          {meMember && <Avatar emoji={meMember.emoji} size="sm" />}
          <div className="min-w-0 flex-1">
            <p className={clsx("font-black truncate", myTurnToAct ? "text-gold-light" : "text-white/85")}>{statusText}</p>
            <p className="text-xs text-white/60">
              {meMember?.nickname} · 총점 <b className="text-white tabular-nums">{g.totals[me] ?? 0}</b>
              {seatFx?.inducer === me && <span className="ml-1.5 rounded-full bg-bbung px-1.5 font-black text-white animate-bounce inline-block">+30 🤪</span>}
            </p>
          </div>
          {myTurnToAct && remainSec !== null && (
            <span
              className={clsx(
                "inline-flex items-center gap-1 rounded-full px-2.5 h-8 text-sm font-black tabular-nums",
                remainSec <= 5 ? "bg-bbung text-white" : "bg-gold text-amber-950",
              )}
            >
              <Timer size={14} aria-hidden />
              {remainSec}초
            </span>
          )}
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
          {myTurnToAct && g.turnEndsAt && (
            <div
              className={clsx("h-full transition-[width] duration-200", (remainSec ?? 99) <= 5 ? "bg-bbung" : "bg-gold")}
              style={{ width: `${Math.min(100, ((remainMs ?? 0) / (view.settings.turnSeconds * 1000)) * 100)}%` }}
            />
          )}
        </div>

        {/* 손패: 위로 올라오는 카드 자리(pt-4)까지 미리 확보 */}
        <div className="flex justify-center gap-1.5 pt-4 pb-3 min-h-[6.4rem] items-end">
          {hand.map((c) => (
            <PlayingCard key={c} card={c} size="md" selected={selected === c} onClick={g.can.discard ? () => onCardTap(c) : undefined} />
          ))}
        </div>

        {/* 행동 버튼: 뻥 버튼도 여기 안에 (화면 위에 떠서 가리지 않게) */}
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {g.can.bbung && (
              <motion.button
                key="bbung"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => send("game:bbung", { cards: g.can.bbung })}
                className="w-full h-16 rounded-2xl bg-bbung text-white text-3xl font-black tracking-wider shadow-[0_5px_0_#b3170f,0_0_32px_rgba(255,59,48,.55)] flex items-center justify-center gap-2"
              >
                <Zap size={28} fill="currentColor" aria-hidden />
                뻥!
              </motion.button>
            )}
          </AnimatePresence>

          {actionCount > 0 ? (
            <div className={clsx("grid gap-2", actionCount === 1 ? "grid-cols-1" : "grid-cols-2")}>
              {g.can.draw && (
                <Button variant="gold" onClick={() => send("game:draw")}>
                  <Layers size={20} aria-hidden /> 뽑기
                </Button>
              )}
              {g.can.stop && (
                <Button variant="light" onClick={() => send("game:stop")}>
                  <Hand size={20} aria-hidden /> 스탑
                </Button>
              )}
              {g.can.discard && (
                <Button variant="gold" disabled={!selected} onClick={() => selected && discard(selected)}>
                  <Send size={18} aria-hidden /> {selected ? "이 카드 내기" : "카드를 탭하세요"}
                </Button>
              )}
              {g.can.jokbo && (
                <Button variant="light" className="text-felt animate-pulse" onClick={() => send("game:jokbo")}>
                  <Sparkles size={20} className="text-gold-dark" aria-hidden /> 족보 완성!
                </Button>
              )}
              {g.can.three && (
                <Button variant="light" onClick={() => send("game:three")}>
                  <Target size={20} aria-hidden /> 3장 종료 선언
                </Button>
              )}
            </div>
          ) : (
            !g.can.bbung && (
              <p className="h-12 flex items-center justify-center rounded-2xl bg-white/5 text-sm font-bold text-white/60">
                같은 숫자 2장이 있으면 뻥 버튼이 나타나요
              </p>
            )
          )}
        </div>
      </section>

      {/* 뻥 효과 */}
      <BbungFx fx={bbungFx} bonus={30} />

      {/* 라운드 배너 */}
      <AnimatePresence>
        {banner && (
          <motion.div
            className="fixed inset-x-0 top-1/3 z-40 flex justify-center pointer-events-none"
            initial={{ x: -300, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 300, opacity: 0 }}
          >
            <span className="bg-gold text-amber-950 text-4xl font-black px-10 py-4 rounded-2xl shadow-2xl">{banner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {(g.phase === "roundOver" || g.phase === "gameOver") && g.lastResult && <RoundResult view={view} onShowFinal={onShowFinal} />}

      {/* 채팅 */}
      <Modal
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        title={
          <>
            <MessageCircle size={22} className="text-felt" aria-hidden /> 채팅
          </>
        }
      >
        <Chat className="h-80" />
      </Modal>

      {/* 메뉴 */}
      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title="메뉴">
        <div className="space-y-2 pb-2">
          <Button variant="secondary" className="w-full justify-start" onClick={() => { setMenuOpen(false); setRules(true); }}>
            <BookOpen size={20} className="text-felt" aria-hidden /> 규칙 보기
          </Button>
          <Button variant="secondary" className="w-full justify-start" onClick={() => setSoundOn(!soundOn)}>
            {soundOn ? <VolumeX size={20} className="text-felt" aria-hidden /> : <Volume2 size={20} className="text-felt" aria-hidden />}
            {soundOn ? "소리 끄기" : "소리 켜기"}
          </Button>
          <Button variant="danger" className="w-full justify-start" onClick={leave}>
            <LogOut size={20} aria-hidden /> 게임 나가기 (봇이 대신 플레이)
          </Button>
        </div>
      </Modal>
    </motion.main>
  );
}

/** 상대방 자리: 아바타(차례면 시간 원), 이름, 카드 수, 총점 */
function Seat({ m, view, remainMs, fx }: { m: MemberView; view: RoomView; remainMs: number | null; fx: "bbung" | "victim" | null }) {
  const g = view.game!;
  const acting = g.actor === m.id;
  const total = view.settings.turnSeconds * 1000;
  const ratio = acting && remainMs !== null ? remainMs / total : acting ? 1 : 0;
  const count = g.handCounts[m.id] ?? 0;
  const C = 2 * Math.PI * 23;
  return (
    <div
      className={clsx(
        "w-[4.6rem] shrink-0 rounded-2xl px-1 pt-2 pb-1.5 text-center transition",
        acting ? "bg-gold/20 ring-2 ring-gold" : "bg-black/20",
        fx === "victim" && "!bg-bbung/30 ring-2 ring-bbung",
      )}
    >
      <div className="relative mx-auto w-12 h-12 flex items-center justify-center">
        {acting && (
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 50 50" aria-hidden>
            <circle cx="25" cy="25" r="23" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" />
            <circle cx="25" cy="25" r="23" fill="none" stroke="#f5b700" strokeWidth="3" strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} strokeLinecap="round" />
          </svg>
        )}
        <Avatar emoji={m.emoji} size="sm" dim={!m.connected} />
        {fx === "bbung" && (
          <motion.span
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: -12 }}
            className="absolute -top-2 -right-3 rounded-lg bg-bbung px-1.5 py-0.5 text-xs font-black shadow"
          >
            뻥 😝
          </motion.span>
        )}
        {fx === "victim" && (
          <motion.span
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: [-2, -14, -10], opacity: 1 }}
            className="absolute -top-3 -right-3 rounded-lg bg-gold px-1.5 py-0.5 text-xs font-black text-amber-950 shadow"
          >
            +30 🤪
          </motion.span>
        )}
        {!m.isBot && !m.connected && (
          <span className="absolute -bottom-1 -right-1 rounded-full bg-gray-700 p-0.5" title="연결 끊김 · 봇이 대신 플레이">
            <Bot size={12} aria-label="봇이 대신 플레이" />
          </span>
        )}
      </div>
      <p className="mt-1 text-xs font-black truncate">{m.nickname}</p>
      <p className="mt-0.5 flex items-center justify-center gap-1 text-xs text-white/75 tabular-nums">
        <span className="inline-block w-2.5 h-3.5 rounded-[2px] bg-[#d9483a] border border-white/80" aria-hidden />
        {count} · {g.totals[m.id] ?? 0}점
      </p>
    </div>
  );
}
