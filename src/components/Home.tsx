"use client";

import { FormEvent, useEffect, useState } from "react";
import { useClient } from "@/lib/client";
import clsx from "clsx";
import { BookOpen, Check, ChevronRight, Coins, MessageCircle, Plus, Trophy, X } from "lucide-react";
import { Avatar, Button, Panel } from "./ui";
import { PlayingCard } from "./PlayingCard";
import { RulesModal } from "./Rules";
import { AdBanner } from "./AdBanner";
import { startKakaoLogin } from "@/lib/kakao";
import { cleanNickname } from "@shared/nickname";
import { FREE_CHARACTERS } from "@shared/progress";
import { ProfileModal, TierBadge } from "./Profile";
import { RankingModal } from "./Ranking";

export function Home() {
  const { profile, saveProfile, logout, send, status, isKakao, notice, clearNotice, recordsOn, record } = useClient();
  const [nickname, setNickname] = useState("");
  const [emoji, setEmoji] = useState("🐶");
  const [code, setCode] = useState("");
  const [rules, setRules] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // 초대 링크(?code=XXXXX)로 들어오면 코드 채워두기
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c) {
      setInviteCode(c.toUpperCase());
      setCode(c.toUpperCase());
    }
  }, []);

  // 로그인 상태에서 초대 코드가 있으면 자동 입장
  useEffect(() => {
    if (status !== "online" || !inviteCode) return;
    setInviteCode(null);
    window.history.replaceState(null, "", "/");
    void send("room:join", { code: inviteCode });
  }, [status, inviteCode, send]);

  const badNickname = nickname.trim() !== "" && !cleanNickname(nickname);

  const enter = (e: FormEvent) => {
    e.preventDefault();
    const clean = cleanNickname(nickname);
    if (!clean) return;
    saveProfile({ nickname: clean, emoji });
  };

  const create = async () => {
    setBusy(true);
    await send("room:create");
    setBusy(false);
  };
  const join = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    await send("room:join", { code });
    setBusy(false);
  };

  return (
    <main className="min-h-dvh bg-cream text-ink flex flex-col items-center px-4 pt-10 pb-safe">
      <RulesModal open={rules} onClose={() => setRules(false)} />
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
      <RankingModal open={rankingOpen} onClose={() => setRankingOpen(false)} />

      {/* 로고: 카드 두 장 */}
      <div className="text-center mb-6">
        <div className="relative mx-auto h-28 w-32" aria-hidden>
          <div className="absolute left-3 top-2 -rotate-12">
            <PlayingCard card="A♠" size="lg" />
          </div>
          <div className="absolute right-3 top-0 rotate-12">
            <PlayingCard card="K♥" size="lg" />
          </div>
        </div>
        <h1 className="text-5xl font-black text-felt tracking-tight mt-3">뻥카비</h1>
        <p className="mt-2 text-ink/60 font-bold">친구들과 우당탕탕 심리 카드게임</p>
      </div>

      {notice && (
        <div role="alert" className="w-full max-w-sm mb-4 flex items-center gap-2 rounded-2xl bg-gold/25 border border-gold px-4 py-2">
          <p className="flex-1 text-sm font-bold">{notice}</p>
          <button onClick={clearNotice} aria-label="안내 닫기" className="h-11 w-11 -mr-2 shrink-0 inline-flex items-center justify-center">
            <X size={18} />
          </button>
        </div>
      )}

      <Panel className="w-full max-w-sm p-5">
        {!profile ? (
          <form onSubmit={enter} className="space-y-5">
            {isKakao ? (
              <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-felt bg-felt/10 rounded-xl py-2.5">
                <Check size={16} aria-hidden /> 카카오 로그인 완료! 닉네임을 정해 주세요
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={startKakaoLogin}
                  className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FEE500] text-[#191919] font-black shadow-pop active:translate-y-0.5 active:shadow-none"
                >
                  <MessageCircle size={20} fill="currentColor" aria-hidden /> 카카오로 시작하기
                </button>
                <div className="flex items-center gap-3 text-xs font-bold text-ink/50">
                  <span className="h-px flex-1 bg-ink/10" />
                  또는 게스트로 시작
                  <span className="h-px flex-1 bg-ink/10" />
                </div>
              </>
            )}
            <fieldset>
              <legend className="text-sm font-black text-center w-full mb-2">캐릭터를 골라요</legend>
              <div className="grid grid-cols-6 gap-1.5">
                {FREE_CHARACTERS.map((e) => (
                  <button
                    type="button"
                    key={e}
                    onClick={() => setEmoji(e)}
                    aria-pressed={emoji === e}
                    className={clsx(
                      "text-2xl aspect-square min-h-11 rounded-xl transition",
                      emoji === e ? "bg-gold/25 ring-2 ring-gold" : "opacity-60 hover:opacity-100 hover:bg-ink/5",
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="text-sm font-black">닉네임</span>
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={10}
                placeholder="최대 10자"
                className="mt-1 w-full text-center text-lg font-bold rounded-2xl border-2 border-ink/10 bg-white px-4 py-3 outline-none focus:border-felt"
                aria-invalid={badNickname}
                aria-describedby={badNickname ? "nickname-error" : undefined}
              />
              {badNickname && (
                <span id="nickname-error" role="alert" className="mt-1.5 block text-center text-sm font-bold text-rose-700">
                  이 닉네임은 쓸 수 없어요. 글자나 숫자를 넣어 주세요.
                </span>
              )}
            </label>
            <Button className="w-full text-lg" disabled={!cleanNickname(nickname)}>
              시작하기
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar emoji={profile.emoji} size="md" />
              <div className="flex-1 min-w-0">
                <p className="font-black text-lg truncate">{profile.nickname}</p>
                <p className="text-xs font-bold text-ink/50">{isKakao ? "카카오 계정" : "게스트"}</p>
              </div>
              <button onClick={logout} className="min-h-11 px-3 text-sm font-bold text-ink/50 underline underline-offset-2">
                바꾸기
              </button>
            </div>
            {recordsOn &&
              (isKakao ? (
                <button
                  onClick={() => setProfileOpen(true)}
                  className="w-full min-h-14 flex items-center gap-2 rounded-2xl bg-cream px-4 text-left font-black"
                >
                  {record ? (
                    <>
                      <TierBadge rating={record.rating} />
                      <span className="tabular-nums">{record.rating}점</span>
                      <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
                        <Coins size={18} className="text-gold-dark" aria-label="코인" /> {record.coins.toLocaleString()}
                      </span>
                    </>
                  ) : (
                    <span className="flex-1">내 프로필</span>
                  )}
                  <ChevronRight size={18} className="text-ink/40 shrink-0" aria-hidden />
                </button>
              ) : (
                <button onClick={startKakaoLogin} className="w-full min-h-14 rounded-2xl bg-cream px-4 py-2 text-sm font-bold text-ink/70">
                  <span className="underline underline-offset-2">카카오로 로그인</span>하면 점수와 코인이 쌓여요
                </button>
              ))}
            <Button className="w-full text-lg" onClick={create} disabled={busy}>
              <Plus size={22} aria-hidden /> 방 만들기
            </Button>
            <form onSubmit={join} className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="방 코드"
                aria-label="방 코드 5자리"
                className="flex-1 min-w-0 min-h-12 text-center text-lg font-black tracking-[0.3em] rounded-2xl border-2 border-ink/10 bg-white px-3 outline-none focus:border-felt"
              />
              <Button variant="gold" disabled={busy || code.length < 5}>
                입장
              </Button>
            </form>
          </div>
        )}
        <div className="mt-4 flex">
          {profile && recordsOn && (
            <button onClick={() => setRankingOpen(true)} className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 text-sm font-bold text-felt">
              <Trophy size={16} aria-hidden /> 랭킹
            </button>
          )}
          <button onClick={() => setRules(true)} className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 text-sm font-bold text-felt">
            <BookOpen size={16} aria-hidden /> 규칙 보기
          </button>
        </div>
      </Panel>

      <div className="mt-auto pt-10 w-full flex flex-col items-center gap-4">
        <AdBanner />
        <p className="text-xs text-ink/40 font-bold">© 임진한 · 뻥카비 v{process.env.NEXT_PUBLIC_APP_VERSION}</p>
      </div>
    </main>
  );
}
