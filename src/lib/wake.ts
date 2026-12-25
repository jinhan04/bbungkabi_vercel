export const SERVER_DOWN = "게임 서버에 연결하지 못했어요. 잠시 후 다시 로그인해 주세요.";

type Options = { limitMs?: number; tryMs?: number; pauseMs?: number; fetchFn?: typeof fetch };

/**
 * 잠든 무료 서버가 깨어날 때까지 기다립니다 (최대 4분. 실제로 재 보니 2분쯤 걸림).
 * 잠든 동안 Render는 바로 502를 돌려주거나 한참 답을 안 합니다. 그래서 한 번에 오래 기다리지 않고 나눠서 다시 물어봅니다.
 */
export async function waitForServer(
  serverUrl: string,
  { limitMs = 240_000, tryMs = 20_000, pauseMs = 2_000, fetchFn = fetch }: Options = {},
): Promise<void> {
  const deadline = Date.now() + limitMs;
  while (Date.now() < deadline) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), tryMs);
    try {
      if ((await fetchFn(`${serverUrl}/health`, { signal: abort.signal, cache: "no-store" })).ok) return;
    } catch {
      // 아직 안 깨어남. 잠시 뒤 다시 물어봄
    } finally {
      clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, pauseMs));
  }
  throw new Error(SERVER_DOWN);
}
