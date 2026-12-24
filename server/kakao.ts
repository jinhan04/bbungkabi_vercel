/**
 * 카카오 로그인 확인 (REST API 방식)
 * 1) 화면이 카카오 로그인 후 받은 "인가 코드"를 카카오 토큰으로 바꾸고
 * 2) 그 토큰으로 카카오 회원번호를 확인합니다.
 * 환경변수: KAKAO_REST_API_KEY (필수), KAKAO_CLIENT_SECRET (카카오 콘솔에서 켰을 때만)
 */
export async function kakaoLogin(code: string, redirectUri: string): Promise<string> {
  const clientId = process.env.KAKAO_REST_API_KEY;
  if (!clientId) throw new Error("KAKAO_REST_API_KEY가 설정되지 않았습니다.");

  const body = new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, redirect_uri: redirectUri, code });
  if (process.env.KAKAO_CLIENT_SECRET) body.set("client_secret", process.env.KAKAO_CLIENT_SECRET);

  const tokenRes = await fetch("https://kauth.kakao.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body,
  });
  const token = (await tokenRes.json()) as { access_token?: string; error_description?: string };
  if (!tokenRes.ok || !token.access_token) throw new Error(`카카오 토큰 실패: ${token.error_description ?? tokenRes.status}`);

  const meRes = await fetch("https://kapi.kakao.com/v2/user/me", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  const me = (await meRes.json()) as { id?: number };
  if (!meRes.ok || !me.id) throw new Error(`카카오 회원 정보 실패: ${meRes.status}`);
  return String(me.id);
}
