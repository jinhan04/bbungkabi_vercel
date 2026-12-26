import { Pool, types } from "pg";

/** 데이터베이스에 SQL을 보내는 최소한의 통로 */
export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
export type Db = {
  query: Query;
  /** 안의 작업이 전부 성공하거나 전부 취소됨 */
  tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
};

/**
 * DATABASE_URL로 데이터베이스에 연결합니다.
 *   postgresql://...  실제 데이터베이스 (Neon 등)
 *   memory            테스트용. 서버를 끄면 사라짐
 *   (없음)            null → 기록 기능을 끄고 게임만 동작
 */
export async function connectDb(url: string | undefined): Promise<Db | null> {
  if (!url) return null;
  if (url === "memory") return memoryDb();

  types.setTypeParser(types.builtins.INT8, Number); // count(), sum() 결과를 숫자로
  const pool = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 10_000, query_timeout: 10_000 });
  pool.on("error", (e) => console.error("[db]", e.message)); // 쉬던 연결이 끊겨도 서버는 계속
  return {
    query: async (sql, params) => (await pool.query(sql, params)).rows,
    tx: async (fn) => {
      const c = await pool.connect();
      let broken: Error | undefined;
      try {
        await c.query("BEGIN");
        const out = await fn(async (sql, params) => (await c.query(sql, params)).rows);
        await c.query("COMMIT");
        return out;
      } catch (e) {
        await c.query("ROLLBACK").catch((err: Error) => (broken = err));
        throw e;
      } finally {
        c.release(broken);
      }
    },
  };
}

async function memoryDb(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = await PGlite.create();
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pg.query<T>(sql, params)).rows,
    tx: (fn) => pg.transaction((t) => fn(async <T>(sql: string, params?: unknown[]) => (await t.query<T>(sql, params)).rows)),
  };
}
