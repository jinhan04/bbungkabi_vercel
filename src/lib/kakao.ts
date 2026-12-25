import { SERVER_URL } from "./client";
import { SERVER_DOWN, waitForServer } from "./wake";

// 카카오 REST API 키 (로그인 주소에 그대로 보이는 공개용 키)
const KAKAO_KEY = process.env.NEXT_PUBLIC_KAKAO_REST_API_KEY || "c8b6075fd650c4c83ff4f415fee20495";

const redirectUri = () => `${window.location.origin}/auth/kakao`;

/** 카카오 로그인 화면으로 이동 */
export function startKakaoLogin() {
  const url = new URL("https://kauth.kakao.com/oauth/authorize");
  url.searchParams.set("client_id", KAKAO_KEY);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("response_type", "code");
  window.location.href = url.toString();
}

/** 카카오가 돌려준 인가 코드를 게임 서버에 보내 로그인 토큰을 받음 */
export async function finishKakaoLogin(code: string): Promise<string> {
  // 인가 코드는 한 번만 쓸 수 있어서, 서버가 깨어난 걸 확인한 뒤에 딱 한 번 보냄
  await waitForServer(SERVER_URL);
  const res = await fetch(`${SERVER_URL}/auth/kakao`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, redirectUri: redirectUri() }),
  }).catch(() => {
    throw new Error(SERVER_DOWN); // 브라우저의 영어 오류("Load failed") 대신
  });
  const data = (await res.json()) as { ok: boolean; token?: string; error?: string };
  if (!data.ok || !data.token) throw new Error(data.error || "카카오 로그인 실패");
  return data.token;
}
