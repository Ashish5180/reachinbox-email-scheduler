import pg from 'pg';
import systemConfig from './index.js';

const { Pool } = pg;

/**
 * Enterprise PostgreSQL Connection Pool Instance
 * Configured specifically for high-throughput transactional writes and SSL guarantees.
 */
const postgresConnectionPool = new Pool({
  connectionString: systemConfig.persistence.postgresUri,
  ssl: systemConfig.persistence.postgresUri.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : undefined,
  max: 25, // Maximum concurrent database connections in pool
  idleTimeoutMillis: 30000, // Close idle connections after 30s
  connectionTimeoutMillis: 12000, // 12s connection acquisition timeout
});

postgresConnectionPool.on('error', (unexpectedPoolError: Error) => {
  console.error('[ERROR] [DatabasePool] Unexpected error on idle PostgreSQL client:', unexpectedPoolError);
});

/**
 * Execute an atomic parameterized query against the connection pool.
 *
 * @template T Result row model
 * @param sqlStatement SQL query string with parameter placeholders ($1, $2)
 * @param queryParameters Array of parameter bindings to prevent SQL injection
 * @returns Promise resolving to the query result envelope
 */
export const executeDatabaseQuery = async <T extends pg.QueryResultRow = any>(
  sqlStatement: string,
  queryParameters?: any[]
): Promise<pg.QueryResult<T>> => {
  const executionStartTime = Date.now();
  try {
    const result = await postgresConnectionPool.query<T>(sqlStatement, queryParameters);
    const duration = Date.now() - executionStartTime;
    if (duration > 1000) {
      console.warn(`[WARN] [DatabasePool] Slow Query (${duration}ms):`, sqlStatement.substring(0, 100));
    }
    return result;
  } catch (queryExecutionError) {
    console.error('[ERROR] [DatabasePool] Query Execution Failure:', {
      sql: sqlStatement,
      error: (queryExecutionError as Error).message,
    });
    throw queryExecutionError;
  }
};

/**
 * Convenient alias for backward-compatibility with existing imports.
 */
export const query = executeDatabaseQuery;

/**
 * Acquire a dedicated client from the pool for manual multi-statement transactions.
 */
export const acquireTransactionClient = (): Promise<pg.PoolClient> => {
  return postgresConnectionPool.connect();
};

export const getClient = acquireTransactionClient;

export default postgresConnectionPool;
