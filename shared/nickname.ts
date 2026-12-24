import { LIMITS } from "./protocol";

/** 닉네임 정리: 줄바꿈, < >, 눈에 안 보이는 글자를 빼고 최대 길이로 자름. 남는 글자가 없으면 빈 문자열 */
export function cleanNickname(s: unknown): string {
  const visible = String(s ?? "").replace(/[\u0000-\u001f<>\u115f\u1160\u200b\u200c\u200e\u200f\u2060\u3164\ufeff\uffa0]/g, "");
  return [...visible.trim()].slice(0, LIMITS.nicknameMax).join("").trim();
}
