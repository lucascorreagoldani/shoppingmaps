import pg, { type Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import type { IDatabaseClient } from "../../domain/interfaces/index.js";

const { Pool: PgPool } = pg;

/**
 * Pooled PostgreSQL client wrapper supporting transactions and health checks.
 */
export class PostgresDatabase implements IDatabaseClient {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new PgPool({
      connectionString,
      max: 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  public async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  public async withTransaction<T>(
    fn: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  public async ping(): Promise<boolean> {
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}
