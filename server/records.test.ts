import { beforeEach, describe, expect, it } from "vitest";
import { connectDb } from "./db";
import { FinishedGame, Records } from "./records";

/** 기록 저장 테스트. 메모리 안의 진짜 PostgreSQL(PGlite)에 같은 SQL을 실행 */
let r: Records;
let n = 0;
beforeEach(async () => {
  r = new Records((await connectDb("memory"))!);
});

const user = (id: string) => ({ id: `kakao:${id}`, nickname: id, emoji: "🐶" });
/** 등수 순서대로 이름을 적으면 끝난 판이 됨. "bot:", "guest:"로 시작하면 기록 없는 사람, 끝에 "!"는 나간 사람 */
function game(names: string[], rounds = 5): FinishedGame {
  return {
    gameId: `g${n++}`, rounds,
    players: names.map((name, i) => {
      const id = name.replace("!", "");
      return { ...user(id), ...(id.includes(":") ? { id } : {}), rank: i + 1, present: !name.endsWith("!") };
    }),
  };
}

describe("기록 저장", () => {
  it("처음 들어오면 1000점, 100코인, 순위 없음", async () => {
    expect(await r.profile(user("a"))).toEqual({ rating: 1000, coins: 100, games: 0, wins: 0, characters: [], rank: null, recent: [] });
  });

  it("두 명이 하면 점수, 코인, 전적, 랭킹이 바뀜", async () => {
    const w = await r.saveGame(game(["a", "b"]));
    expect(w["kakao:a"]).toEqual({ rated: true, ratingChange: 16, rating: 1016, coins: 35, dailyMax: false });
    expect(w["kakao:b"]).toMatchObject({ ratingChange: -16, rating: 984, coins: 25 });
    const a = await r.profile(user("a"));
    expect(a).toMatchObject({ rating: 1016, coins: 135, games: 1, wins: 1, rank: 1 });
    expect(a.recent[0]).toMatchObject({ rank: 1, playerCount: 2, rated: true, ratingChange: 16, coins: 35 });
    expect(Math.abs(a.recent[0].at - Date.now())).toBeLessThan(60_000);
    const list = await r.ranking("kakao:b");
    expect(list.map((x) => [x.rank, x.nickname, x.me])).toEqual([[1, "a", false], [2, "b", true]]);
    expect(JSON.stringify(list)).not.toContain("kakao:");
  });

  it("봇이나 게스트하고만 하면 코인만 받고 점수와 랭킹은 그대로", async () => {
    const w = await r.saveGame(game(["a", "bot:1", "guest:2"]));
    expect(w).toEqual({ "kakao:a": { rated: false, ratingChange: 0, rating: 1000, coins: 45, dailyMax: false } });
    expect(await r.ranking("kakao:a")).toEqual([]);
  });

  it("짧은 판(1라운드)은 점수에 반영하지 않음", async () => {
    expect((await r.saveGame(game(["a", "b"], 1)))["kakao:a"]).toMatchObject({ rated: false, ratingChange: 0, coins: 5 });
  });

  it("나간 사람은 코인을 못 받지만 점수는 반영됨", async () => {
    expect((await r.saveGame(game(["a", "b!"])))["kakao:b"]).toMatchObject({ coins: 0, ratingChange: -16 });
  });

  it("하루에 500코인까지만 얻음", async () => {
    let last;
    for (let i = 0; i < 8; i++) last = (await r.saveGame(game(["a", "bot:1", "bot:2", "bot:3"], 10)))["kakao:a"];
    expect(last).toMatchObject({ coins: 0, dailyMax: true });
    expect((await r.profile(user("a"))).coins).toBe(600);
  });

  it("같은 판을 두 번 저장해도 한 번만 반영됨", async () => {
    const g = game(["a", "b"]);
    await r.saveGame(g);
    await expect(r.saveGame(g)).rejects.toThrow();
    expect(await r.profile(user("a"))).toMatchObject({ rating: 1016, coins: 135, games: 1 });
  });
});

describe("캐릭터 사기", () => {
  it("코인이 있으면 사고, 동시에 눌러도 한 번만 결제됨", async () => {
    await r.profile(user("a"));
    expect(await r.canUse("kakao:a", "🐹")).toBe(false);
    const results = await Promise.all([r.buy("kakao:a", "🐹"), r.buy("kakao:a", "🐹")]);
    expect(results.filter((x) => x.ok)).toHaveLength(1);
    expect(await r.profile(user("a"))).toMatchObject({ coins: 0, characters: ["🐹"] });
    expect(await r.canUse("kakao:a", "🐹")).toBe(true);
    expect(await r.canUse("kakao:b", "🐹")).toBe(false);
  });
  it("코인이 모자라거나 없는 캐릭터면 거절", async () => {
    await r.profile(user("a"));
    expect(await r.buy("kakao:a", "🐲")).toEqual({ ok: false, error: "코인이 모자라요." });
    expect((await r.buy("kakao:a", "💩")).ok).toBe(false);
    expect((await r.profile(user("a"))).coins).toBe(100);
  });
});
