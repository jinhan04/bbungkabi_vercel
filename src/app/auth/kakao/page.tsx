"use client";

import { useEffect, useState } from "react";
import { finishKakaoLogin } from "@/lib/kakao";
import { TOKEN_KEY } from "@/lib/client";

/** 카카오 로그인 후 돌아오는 페이지 */
export default function KakaoCallback() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");
    if (!code) {
      setError("카카오 로그인이 취소되었어요.");
      return;
    }
    finishKakaoLogin(code)
      .then((token) => {
        localStorage.setItem(TOKEN_KEY, token);
        window.location.replace("/");
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center bg-cream text-gray-800 p-6 text-center">
      {error ? (
        <>
          <p className="text-xl font-black">😢 {error}</p>
          <a href="/" className="mt-4 font-bold text-orange-600 underline">
            처음으로
          </a>
        </>
      ) : (
        <p className="text-xl font-black animate-pulse">카카오 로그인 중... (서버가 잠들어 있으면 1분 정도 걸려요)</p>
      )}
    </main>
  );
}
