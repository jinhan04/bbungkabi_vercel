import { describe, expect, it } from "vitest";
import { cleanNickname } from "./nickname";

describe("닉네임 정리", () => {
  it("기호나 안 보이는 글자뿐이면 빈 문자열", () => {
    for (const bad of ["<>", "  ", "\u3164", "\u200b\u200b", null, undefined]) expect(cleanNickname(bad)).toBe("");
  });
  it("평범한 닉네임은 그대로, 길면 10자까지", () => {
    expect(cleanNickname(" 지난 ")).toBe("지난");
    expect(cleanNickname("가나다라마바사아자차카타")).toBe("가나다라마바사아자차");
    expect(cleanNickname("🐶".repeat(12))).toBe("🐶".repeat(10));
  });
});
