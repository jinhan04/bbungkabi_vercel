import jwt from "jsonwebtoken";
import { randomBytes } from "crypto";

/**
 * 로그인 토큰 (브라우저에 저장되는 "출입증").
 * 닉네임이 아니라 이 토큰 안의 userId로 사람을 구분하므로, 같은 닉네임을 써도 남의 자리에 못 들어옵니다.
 * 카카오 로그인을 붙이면 userId가 "kakao:<id>" 형태가 됩니다.
 */
const SECRET = process.env.JWT_SECRET || randomBytes(32).toString("hex");
if (!process.env.JWT_SECRET) console.warn("[auth] JWT_SECRET이 없어 임시 비밀값을 씁니다. 서버를 다시 켜면 게스트 토큰이 초기화됩니다.");

export function issueToken(userId: string): string {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn: "180d" });
}

export function verifyToken(token: unknown): string | null {
  if (typeof token !== "string" || !token) return null;
  try {
    const p = jwt.verify(token, SECRET);
    return typeof p === "object" && typeof p.sub === "string" ? p.sub : null;
  } catch {
    return null;
  }
}
