import type { Db, Query } from "./db";
import type { MyProfile, RankingRow, Reward } from "../shared/protocol";
import { DAILY_COIN_MAX, RATED_MIN_ROUNDS, START_COINS, START_RATING, coinReward, ratingChanges, shopItem } from "../shared/progress";

/** 카카오로 로그인한 사람만 기록이 남음 */
export const hasRecords = (userId: string) => userId.startsWith("kakao:");

export type FinishedGame = {
  gameId: string;
  rounds: number;
  /** 봇과 게스트까지 모두 포함. present = 끝날 때 자리에 있었는지 */
  players: { id: string; nickname: string; emoji: string; rank: number; present: boolean }[];
};

const TABLES = [
  `CREATE TABLE IF NOT EXISTS players (
    id          text PRIMARY KEY,
    nickname    text NOT NULL,
    emoji       text NOT NULL,
    rating      int  NOT NULL DEFAULT ${START_RATING},
    coins       int  NOT NULL DEFAULT ${START_COINS} CHECK (coins >= 0),
    games       int  NOT NULL DEFAULT 0,
    wins        int  NOT NULL DEFAULT 0,
    rated_games int  NOT NULL DEFAULT 0,
    characters  text[] NOT NULL DEFAULT '{}',
    created_at  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS game_results (
    game_id       text NOT NULL,
    player_id     text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    rank          int  NOT NULL,
    player_count  int  NOT NULL,
    rated         boolean NOT NULL,
    rating_change int  NOT NULL,
    coins         int  NOT NULL,
    played_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (game_id, player_id)
  )`,
  `CREATE INDEX IF NOT EXISTS game_results_recent ON game_results (player_id, played_at DESC)`,
  `CREATE INDEX IF NOT EXISTS players_rating ON players (rating DESC) WHERE rated_games > 0`,
];

/** 프로필 · 점수 · 랭킹 · 코인 저장소 */
export class Records {
  private tables?: Promise<void>;

  constructor(private db: Db) {}

  /** 처음 쓸 때 표를 만듦. 실패하면 다음에 다시 시도 */
  private ready(): Promise<void> {
    this.tables ??= (async () => {
      for (const sql of TABLES) await this.db.query(sql);
    })().catch((e) => {
      this.tables = undefined;
      throw e;
    });
    return this.tables;
  }

  private async touch(q: Query, p: { id: string; nickname: string; emoji: string }) {
    await q(
      `INSERT INTO players (id, nickname, emoji) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET nickname = excluded.nickname, emoji = excluded.emoji`,
      [p.id, p.nickname, p.emoji],
    );
  }

  /** 닉네임이나 캐릭터를 바꾸면 랭킹에도 바로 보이게 저장 */
  async rename(user: { id: string; nickname: string; emoji: string }) {
    await this.ready();
    await this.touch(this.db.query, user);
  }

  /** 이 캐릭터를 써도 되는지 (무료이거나 산 것) */
  async canUse(userId: string, emoji: string): Promise<boolean> {
    if (!shopItem(emoji)) return true;
    if (!hasRecords(userId)) return false;
    await this.ready();
    const rows = await this.db.query(`SELECT 1 FROM players WHERE id = $1 AND $2 = ANY(characters)`, [userId, emoji]);
    return rows.length > 0;
  }

  async profile(user: { id: string; nickname: string; emoji: string }): Promise<MyProfile> {
    await this.ready();
    await this.touch(this.db.query, user);
    const [p] = await this.db.query<Omit<MyProfile, "recent">>(
      `SELECT rating, coins, games, wins, characters,
              CASE WHEN rated_games > 0 THEN
                (SELECT count(*)::int + 1 FROM players o WHERE o.rated_games > 0 AND o.rating > p.rating)
              END AS rank
       FROM players p WHERE id = $1`,
      [user.id],
    );
    const recent = await this.db.query<MyProfile["recent"][number]>(
      `SELECT rank, player_count AS "playerCount", rated, rating_change AS "ratingChange", coins,
              (extract(epoch FROM played_at) * 1000)::float8 AS at
       FROM game_results WHERE player_id = $1 ORDER BY played_at DESC LIMIT 10`,
      [user.id],
    );
    return { ...p, recent };
  }

  /** 점수 상위 50명. 회원번호는 내보내지 않음 */
  async ranking(userId: string): Promise<RankingRow[]> {
    await this.ready();
    return this.db.query<RankingRow>(
      `SELECT (rank() OVER (ORDER BY rating DESC))::int AS rank, nickname, emoji, rating, games, wins, id = $1 AS me
       FROM players WHERE rated_games > 0 ORDER BY rating DESC, created_at LIMIT 50`,
      [userId],
    );
  }

  /** 캐릭터 사기. 코인이 모자라거나 이미 있으면 아무것도 바뀌지 않음 */
  async buy(userId: string, emoji: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const item = shopItem(emoji);
    if (!item) return { ok: false, error: "팔지 않는 캐릭터입니다." };
    await this.ready();
    // 확인과 결제를 한 문장으로 처리해서, 빠르게 두 번 눌러도 한 번만 빠져나감
    const bought = await this.db.query(
      `UPDATE players SET coins = coins - $2, characters = array_append(characters, $3)
       WHERE id = $1 AND coins >= $2 AND NOT ($3 = ANY(characters)) RETURNING coins`,
      [userId, item.price, emoji],
    );
    if (bought.length) return { ok: true };
    return { ok: false, error: (await this.canUse(userId, emoji)) ? "이미 가지고 있어요." : "코인이 모자라요." };
  }

  /** 끝난 판을 저장하고, 기록이 남는 사람들의 보상을 돌려줌 */
  async saveGame(game: FinishedGame): Promise<Record<string, Reward>> {
    // 두 방이 동시에 끝나도 서로 기다리다 멈추지 않게 항상 같은 순서로 처리
    const saved = game.players.filter((p) => hasRecords(p.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (saved.length === 0) return {};
    await this.ready();
    return this.db.tx(async (q) => {
      for (const p of saved) await this.touch(q, p);
      const rows = await q<{ id: string; rating: number }>(
        `SELECT id, rating FROM players WHERE id = ANY($1) ORDER BY id FOR UPDATE`,
        [saved.map((p) => p.id)],
      );
      const rating = Object.fromEntries(rows.map((r) => [r.id, r.rating]));
      const rated = saved.length >= 2 && game.rounds >= RATED_MIN_ROUNDS;
      const changes = rated ? ratingChanges(saved.map((p) => ({ id: p.id, rank: p.rank, rating: rating[p.id] }))) : {};

      const rewards: Record<string, Reward> = {};
      for (const p of saved) {
        const [{ today }] = await q<{ today: number }>(
          `SELECT coalesce(sum(coins), 0)::int AS today FROM game_results
           WHERE player_id = $1 AND played_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul'`,
          [p.id],
        );
        const opponents = game.players.length - 1;
        const beaten = game.players.filter((o) => o.rank > p.rank).length;
        // 중간에 나간 사람은 코인을 받지 못함
        const earned = p.present ? coinReward(game.rounds, beaten, opponents) : 0;
        const coins = Math.max(0, Math.min(earned, DAILY_COIN_MAX - today));
        const ratingChange = changes[p.id] ?? 0;
        await q(
          `INSERT INTO game_results (game_id, player_id, rank, player_count, rated, rating_change, coins)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [game.gameId, p.id, p.rank, game.players.length, rated, ratingChange, coins],
        );
        await q(
          `UPDATE players SET rating = rating + $2, coins = coins + $3, games = games + 1, wins = wins + $4, rated_games = rated_games + $5
           WHERE id = $1`,
          [p.id, ratingChange, coins, p.rank === 1 && opponents > 0 ? 1 : 0, rated ? 1 : 0],
        );
        rewards[p.id] = { rated, ratingChange, rating: rating[p.id] + ratingChange, coins, dailyMax: coins < earned };
      }
      return rewards;
    });
  }
}
