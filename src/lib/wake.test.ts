import { describe, expect, it, vi } from "vitest";
import { waitForServer } from "./wake";

const fast = { pauseMs: 1, tryMs: 50 };

describe("잠든 서버 기다리기", () => {
  it("몇 번 실패해도 서버가 깨어나면 통과", async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("Load failed"))
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("{}"));
    await waitForServer("http://s", { ...fast, fetchFn: f });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("끝까지 안 깨어나면 쉬운 한국어로 알려줌", async () => {
    const f = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Load failed"));
    await expect(waitForServer("http://s", { ...fast, limitMs: 30, fetchFn: f })).rejects.toThrow("게임 서버에 연결하지 못했어요");
  });
});
