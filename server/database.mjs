import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import pg from "pg";

const { Pool } = pg;
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : value;
});
const rawConnectionString = process.env.DATABASE_URL;
if (!rawConnectionString) {
  throw new Error("DATABASE_URL must contain the Supabase PostgreSQL connection string.");
}
const databaseUrl = new URL(rawConnectionString);
if (databaseUrl.hostname.includes("pooler.supabase.com") && databaseUrl.port === "5432") {
  databaseUrl.port = "6543";
  databaseUrl.searchParams.set("pgbouncer", "true");
}
const connectionString = databaseUrl.toString();
const supabaseCa = readFileSync(new URL("./certs/supabase-prod-ca-2021.crt", import.meta.url), "utf8");

const pool = new Pool({
  connectionString,
  ssl: { ca: supabaseCa, rejectUnauthorized: true },
  max: process.env.VERCEL ? 1 : Number(process.env.DATABASE_POOL_SIZE || 20),
  connectionTimeoutMillis: 15_000,
  idleTimeoutMillis: 30_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  query_timeout: 8_000,
  statement_timeout: 8_000,
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error", error instanceof Error ? error.message : "Unknown error");
});
const transactionClient = new AsyncLocalStorage();

export function translateSql(sql) {
  let translated = sql
    .replace(
      /([A-Za-z_][A-Za-z0-9_.]*)\s*=\s*(\?)\s+COLLATE\s+NOCASE/gi,
      "lower($1) = lower($2)",
    )
    .replace(
      /([A-Za-z_][A-Za-z0-9_.]*)\s+COLLATE\s+NOCASE/gi,
      "lower($1)",
    )
    .replace(
      /strftime\(\s*'%Y-%m-%dT%H:%M:%fZ'\s*,\s*'now'\s*\)/gi,
      "now()",
    )
    .replace(
      /strftime\(\s*'%Y-%m'\s*,\s*created_at\s*\)/gi,
      "to_char(created_at, 'YYYY-MM')",
    )
    .replace(
      /strftime\(\s*'%H'\s*,\s*created_at\s*,\s*'\+1 hour'\s*\)/gi,
      "extract(hour from created_at + interval '1 hour')",
    )
    .replace(
      /date\(\s*'now'\s*,\s*'start of month'\s*,\s*'-5 months'\s*\)/gi,
      "(date_trunc('month', now()) - interval '5 months')::date",
    );
  const ignoreInsert = /\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(translated);
  translated = translated.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i, "INSERT INTO");
  translated = translated.trim().replace(/;$/, "");
  if (ignoreInsert) translated += " ON CONFLICT DO NOTHING";
  return translated;
}

export function bindParameters(sql, parameters) {
  if (parameters.length === 1 && Array.isArray(parameters[0])) {
    parameters = parameters[0];
  }

  if (parameters.length === 1 && parameters[0] && typeof parameters[0] === "object" && !Array.isArray(parameters[0])) {
    const values = [];
    const indexes = new Map();
    const query = sql.replace(/@([A-Za-z_]\w*)/g, (_match, name) => {
      if (!Object.hasOwn(parameters[0], name)) {
        throw new Error(`Missing SQL parameter: ${name}`);
      }
      if (!indexes.has(name)) {
        indexes.set(name, values.length + 1);
        values.push(parameters[0][name]);
      }
      return `$${indexes.get(name)}`;
    });
    return { query, values };
  }

  let index = 0;
  const query = sql.replace(/\?/g, () => {
    index += 1;
    return `$${index}`;
  });
  if (index !== parameters.length) {
    throw new Error(`SQL parameter count mismatch: expected ${index}, received ${parameters.length}.`);
  }
  return { query, values: parameters };
}

async function query(sql, parameters, attempt = 0) {
  const translated = translateSql(sql);
  const bound = bindParameters(translated, parameters);
  const client = transactionClient.getStore();
  try {
    return await (client || pool).query(bound.query, bound.values);
  } catch (error) {
    if (error?.code === "23505") {
      error.code = "DATABASE_CONSTRAINT_UNIQUE";
    }
    const isPoolCapacityError = error?.code === "XX000"
      && /max (?:client )?connections reached/i.test(error?.message || "");
    if (isPoolCapacityError && attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 50 * (2 ** attempt)));
      return query(sql, parameters, attempt + 1);
    }
    throw error;
  }
}

export const db = {
  prepare(sql) {
    return {
      async get(...parameters) {
        const result = await query(sql, parameters);
        return result.rows[0];
      },
      async all(...parameters) {
        const result = await query(sql, parameters);
        return result.rows;
      },
      async run(...parameters) {
        const result = await query(sql, parameters);
        return { changes: result.rowCount };
      },
    };
  },
  transaction(callback) {
    return async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await transactionClient.run(client, callback);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    };
  },
  async connect() {
    await pool.query("SELECT 1");
  },
  async close() {
    await pool.end();
  },
};
