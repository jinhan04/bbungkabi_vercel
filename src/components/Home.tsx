"use client";

import { FormEvent, useEffect, useState } from "react";
import { useClient } from "@/lib/client";
import { Button } from "./ui";
import { RulesModal } from "./Rules";
import { AdBanner } from "./AdBanner";
import { startKakaoLogin } from "@/lib/kakao";

const EMOJIS = ["🐶", "🐱", "🦊", "🐰", "🐻", "🐼", "🐯", "🦁", "🐸", "🐷", "🐵", "🐧"];

export function Home() {
  const { profile, saveProfile, logout, send, status, isKakao } = useClient();
  const [nickname, setNickname] = useState("");
  const [emoji, setEmoji] = useState("🐶");
  const [code, setCode] = useState("");
  const [rules, setRules] = useState(false);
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

  const enter = (e: FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) return;
    saveProfile({ nickname: nickname.trim(), emoji });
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
    <main className="min-h-dvh bg-cream text-gray-800 flex flex-col items-center px-4 pt-10 pb-6">
      <RulesModal open={rules} onClose={() => setRules(false)} />

      <div className="text-center mb-6">
        <div className="text-6xl">🃏</div>
        <h1 className="text-5xl font-black text-orange-500 tracking-tight mt-2">뻥카비</h1>
        <p className="mt-2 text-gray-500 font-bold">친구들과 우당탕탕 심리 카드게임</p>
      </div>

      <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-6 border-4 border-orange-100">
        {!profile ? (
          <form onSubmit={enter} className="space-y-5">
            {isKakao ? (
              <p className="text-center text-sm font-bold text-amber-700 bg-amber-50 rounded-xl py-2">✅ 카카오 로그인 완료! 닉네임을 정해 주세요</p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={startKakaoLogin}
                  className="w-full rounded-2xl bg-[#FEE500] text-[#191919] font-black py-3 shadow-pop active:translate-y-0.5 active:shadow-none"
                >
                  💬 카카오로 시작하기
                </button>
                <p className="text-center text-xs text-gray-400">또는 게스트로 바로 시작</p>
              </>
            )}
            <div>
              <p className="text-sm font-black text-center mb-2">캐릭터를 골라요</p>
              <div className="grid grid-cols-6 gap-2">
                {EMOJIS.map((e) => (
                  <button
                    type="button"
                    key={e}
                    onClick={() => setEmoji(e)}
                    className={`text-2xl aspect-square rounded-xl transition ${
                      emoji === e ? "bg-orange-100 ring-2 ring-orange-400 scale-110" : "opacity-50 hover:opacity-100"
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={10}
              placeholder="닉네임 (최대 10자)"
              className="w-full text-center text-lg font-bold rounded-2xl border-2 border-gray-200 px-4 py-3 outline-none focus:border-orange-400"
            />
            <Button className="w-full text-lg" disabled={!nickname.trim()}>
              시작하기
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-black text-lg">
                <span className="text-2xl mr-1">{profile.emoji}</span>
                {profile.nickname}
                <span className="ml-2 text-xs font-bold text-gray-400">{isKakao ? "카카오" : "게스트"}</span>
              </p>
              <button onClick={logout} className="text-xs font-bold text-gray-400 underline">
                바꾸기
              </button>
            </div>
            <Button className="w-full text-lg" onClick={create} disabled={busy}>
              🎲 방 만들기
            </Button>
            <form onSubmit={join} className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="방 코드"
                className="flex-1 min-w-0 text-center text-lg font-black tracking-[0.3em] rounded-2xl border-2 border-gray-200 px-3 outline-none focus:border-orange-400"
              />
              <Button variant="secondary" disabled={busy || code.length < 5}>
                입장
              </Button>
            </form>
          </div>
        )}
        <button onClick={() => setRules(true)} className="w-full mt-5 text-sm font-bold text-orange-600 underline">
          📖 규칙 보기
        </button>
      </div>

      <div className="mt-auto pt-10 w-full flex flex-col items-center gap-4">
        <AdBanner />
        <p className="text-xs text-gray-400 font-bold">© 임진한 · 뻥카비</p>
      </div>
    </main>
  );
}
