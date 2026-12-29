import { QueryTypes, type Transaction } from 'sequelize';
import { COUNTER_NAMES } from '@hospital/shared';
import { getSequelize } from '../db/connection.js';
import { DocumentCounter } from '../db/models.js';

type CounterName = (typeof COUNTER_NAMES)[keyof typeof COUNTER_NAMES];

const COUNTER_SOURCE: Record<CounterName, { table: string; column: string }> = {
  [COUNTER_NAMES.OPD]: { table: 'pasient_details', column: 'opdId' },
  [COUNTER_NAMES.OPD_SERIAL]: { table: 'pasient_details', column: 'sr' },
  [COUNTER_NAMES.IPD]: { table: 'ipd_details', column: 'ipdno' },
  [COUNTER_NAMES.IPD_SERIAL]: { table: 'ipd_details', column: 'sr_no' },
};

async function readExistingMax(name: CounterName, transaction?: Transaction): Promise<number> {
  const source = COUNTER_SOURCE[name];
  const sequelize = getSequelize();
  const rows = await sequelize.query<{ maxVal: number | null }>(
    `SELECT COALESCE(MAX(\`${source.column}\`), 0) AS maxVal FROM \`${source.table}\``,
    { type: QueryTypes.SELECT, transaction }
  );
  return Number(rows[0]?.maxVal ?? 0);
}

/**
 * Preview next counter value WITHOUT reserving or incrementing it.
 * Safe to call on page load or refresh.
 */
export async function previewNextCounter(name: CounterName): Promise<number> {
  const counter = await DocumentCounter.findByPk(name);
  const currentCounter = Number(counter?.current_value ?? 0);
  const existingMax = await readExistingMax(name);
  return Math.max(currentCounter, existingMax) + 1;
}

/**
 * Atomically increments and returns the next counter value inside an active transaction.
 * Locks the row with SELECT ... FOR UPDATE on MySQL/MariaDB.
 * Initializes missing counters from MAX() in the source table.
 */
export async function allocateNextCounter(
  name: CounterName,
  transaction: Transaction
): Promise<number> {
  const sequelize = getSequelize();
  const supportsRowLock = sequelize.getDialect() !== 'sqlite';

  let counter = await DocumentCounter.findByPk(name, {
    transaction,
    lock: supportsRowLock ? transaction.LOCK.UPDATE : undefined,
  });

  const existingMax = await readExistingMax(name, transaction);

  if (!counter) {
    const startVal = existingMax;
    await DocumentCounter.create(
      { name, current_value: startVal },
      { transaction }
    );
    counter = await DocumentCounter.findByPk(name, {
      transaction,
      lock: supportsRowLock ? transaction.LOCK.UPDATE : undefined,
    });
  }

  const baseValue = Math.max(Number(counter?.current_value ?? 0), existingMax);
  const nextValue = baseValue + 1;

  await DocumentCounter.update(
    { current_value: nextValue },
    { where: { name }, transaction }
  );

  return nextValue;
}

let sqliteWriteQueue: Promise<unknown> = Promise.resolve();

/**
 * Retries a transactional write when concurrent requests collide on row locks,
 * deadlocks (MySQL ER_LOCK_DEADLOCK), or transient SQLite busy locks.
 * On SQLite (single-connection pool), serializes concurrent counter writes in-process
 * so two simultaneous saves never throw "cannot start a transaction within a transaction".
 */
export async function runWithConcurrencyRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 4
): Promise<T> {
  const dialect = getSequelize().getDialect();

  const runWithRetry = async (): Promise<T> => {
    let attempt = 0;
    while (true) {
      attempt += 1;
      try {
        return await operation();
      } catch (err) {
        const msg = String((err as Error)?.message ?? '').toLowerCase();
        const isRetryable =
          msg.includes('deadlock') ||
          msg.includes('lock wait timeout') ||
          msg.includes('sqlite_busy') ||
          msg.includes('database is locked');
        if (!isRetryable || attempt >= maxAttempts) {
          throw err;
        }
        const jitterMs = 25 * attempt + Math.floor(Math.random() * 40);
        await new Promise((resolve) => setTimeout(resolve, jitterMs));
      }
    }
  };

  if (dialect === 'sqlite') {
    const next = sqliteWriteQueue.then(runWithRetry, runWithRetry);
    sqliteWriteQueue = next.catch(() => undefined);
    return next;
  }

  return runWithRetry();
}
