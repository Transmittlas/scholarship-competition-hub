import pg from "pg";

export type Queryable = Readonly<{
  query: <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params?: readonly unknown[]) => Promise<pg.QueryResult<T>>;
}>;
export type Db = Queryable & Readonly<{
  tx: <T>(fn: (client: Queryable) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
}>;

export function createDb(connectionString: string, production: boolean): Db {
  const pool: pg.Pool = new pg.Pool({ connectionString, max: 10, ssl: production && !/localhost|127\.0\.0\.1/.test(connectionString) ? { rejectUnauthorized: false } : undefined });
  pool.on("error", (error: Error): void => { console.error("Unexpected PostgreSQL pool error", error); });
  return {
    query: <T extends pg.QueryResultRow>(text: string, params: readonly unknown[] = []): Promise<pg.QueryResult<T>> => pool.query<T>(text, params as unknown[]),
    async tx<T>(fn: (client: Queryable) => Promise<T>): Promise<T> {
      const client: pg.PoolClient = await pool.connect();
      try {
        await client.query("begin");
        const result: T = await fn({ query: <R extends pg.QueryResultRow>(text: string, params: readonly unknown[] = []): Promise<pg.QueryResult<R>> => client.query<R>(text, params as unknown[]) });
        await client.query("commit");
        return result;
      } catch (error: unknown) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
    close: (): Promise<void> => pool.end(),
  };
}
