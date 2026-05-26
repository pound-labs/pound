import { mock } from "bun:test";
import path from "path";

const ROOT = path.resolve(__dirname, "..");

type SkillRow = {
  id: number;
  userId: number;
  slug: string;
  name: string;
  description: string | null;
  isPublic: boolean;
  bundle: Buffer | null;
  content: string | null;
  fetchCount: number;
};

type UserRow = {
  id: number;
  username: string;
  apiKeyHash: string;
  githubId?: string | null;
};

export const fakeState: {
  skills: SkillRow[];
  users: UserRow[];
  nextId: number;
  lastInsert: any;
  lastUpdate: any;
} = {
  skills: [],
  users: [],
  nextId: 1,
  lastInsert: null,
  lastUpdate: null,
};

export const fakeDb = {
  select(_sel?: any) {
    let table: "skills" | "users" | null = null;
    let predicate: ((row: any) => boolean) | null = null;
    let limitN: number | null = null;
    const ctx: any = {
      from(t: any) {
        table = t.__table ?? null;
        return ctx;
      },
      innerJoin(_tbl: any, _on: any) {
        return ctx;
      },
      where(p: any) {
        predicate = p;
        return ctx;
      },
      orderBy() {
        return ctx;
      },
      limit(n: number) {
        limitN = n;
        return ctx;
      },
      then(resolve: any, reject?: any) {
        try {
          let rows: any[] = [];
          if (table === "users") {
            rows = fakeState.users.map((u) => ({
              users: u,
              id: u.id,
              username: u.username,
              apiKeyHash: u.apiKeyHash,
            }));
          } else if (table === "skills") {
            rows = fakeState.skills.map((s) => {
              const user = fakeState.users.find((u) => u.id === s.userId);
              return {
                skill: s,
                skills: s,
                users: user ?? null,
                ...s,
              };
            });
          }
          if (predicate) rows = rows.filter((r) => predicate!(r));
          if (limitN !== null) rows = rows.slice(0, limitN);
          resolve(rows);
        } catch (err) {
          if (reject) reject(err);
          else throw err;
        }
      },
      catch(_h: any) {
        return ctx;
      },
    };
    return ctx;
  },

  insert(_tbl: any) {
    return {
      values(v: any) {
        fakeState.lastInsert = v;
        const upsert = (set: any) => {
          const existing = fakeState.skills.find((s) => s.userId === v.userId && s.slug === v.slug);
          if (existing) {
            Object.assign(existing, set);
            return false;
          } else {
            const skill: SkillRow = {
              id: fakeState.nextId++,
              userId: v.userId,
              slug: v.slug,
              name: v.name ?? v.slug,
              description: v.description ?? null,
              isPublic: !!v.isPublic,
              bundle: v.bundle ?? null,
              content: v.content ?? null,
              fetchCount: 0,
            };
            fakeState.skills.push(skill);
            return true;
          }
        };
        return {
          onConflictDoUpdate({ set }: any) {
            upsert(set);
            return Promise.resolve();
          },
          then(resolve: any) {
            upsert(v);
            resolve(undefined);
          },
        };
      },
    };
  },

  update(_tbl: any) {
    return {
      set(v: any) {
        fakeState.lastUpdate = v;
        return {
          where(_p: any) {
            const apply = () => {
              const skill = fakeState.skills[0];
              if (skill) {
                if (typeof v.bundle !== "undefined") skill.bundle = v.bundle;
                if (typeof v.content !== "undefined") skill.content = v.content;
                if (typeof v.fetchCount !== "undefined") skill.fetchCount = v.fetchCount;
              }
            };
            const promise: any = Promise.resolve().then(apply);
            promise.catch = function (this: any, h: any) {
              return Promise.prototype.catch.call(this, h);
            };
            return promise;
          },
        };
      },
    };
  },
};

mock.module(path.join(ROOT, "db/index.ts"), () => ({ db: fakeDb }));
mock.module(path.join(ROOT, "db/index"), () => ({ db: fakeDb }));
mock.module(path.join(ROOT, "db"), () => ({ db: fakeDb }));

const col = (table: string, name: string) => ({
  __table: table,
  __col: name,
  name,
});

mock.module(path.join(ROOT, "db/schema.ts"), () => ({
  users: {
    __table: "users",
    id: col("users", "id"),
    username: col("users", "username"),
    apiKeyHash: col("users", "apiKeyHash"),
  },
  skills: {
    __table: "skills",
    id: col("skills", "id"),
    userId: col("skills", "userId"),
    slug: col("skills", "slug"),
    name: col("skills", "name"),
    description: col("skills", "description"),
    isPublic: col("skills", "isPublic"),
    bundle: col("skills", "bundle"),
    content: col("skills", "content"),
    fetchCount: col("skills", "fetchCount"),
    embedding: col("skills", "embedding"),
  },
}));
mock.module(path.join(ROOT, "db/schema"), () => ({
  users: {
    __table: "users",
    id: col("users", "id"),
    username: col("users", "username"),
    apiKeyHash: col("users", "apiKeyHash"),
  },
  skills: {
    __table: "skills",
    id: col("skills", "id"),
    userId: col("skills", "userId"),
    slug: col("skills", "slug"),
    name: col("skills", "name"),
    description: col("skills", "description"),
    isPublic: col("skills", "isPublic"),
    bundle: col("skills", "bundle"),
    content: col("skills", "content"),
    fetchCount: col("skills", "fetchCount"),
    embedding: col("skills", "embedding"),
  },
}));

type Pred = (row: any) => boolean;

function readCol(row: any, column: any): any {
  const tbl = column?.__table;
  const colName = column?.__col;
  if (tbl && colName && row[tbl] && colName in row[tbl]) return row[tbl][colName];
  if (colName && colName in row) return row[colName];
  return undefined;
}

const drizzleMock = {
  eq: (column: any, value: any): Pred => (row: any) => readCol(row, column) === value,
  and: (...preds: Pred[]): Pred => (row) => preds.every((p) => p(row)),
  or: (...preds: Pred[]): Pred => (row) => preds.some((p) => p(row)),
  desc: (col: any) => col,
  asc: (col: any) => col,
  isNotNull: (column: any): Pred => (row: any) => {
    const v = readCol(row, column);
    return v !== null && v !== undefined;
  },
  ilike: (column: any, pattern: string): Pred => {
    const re = new RegExp(
      "^" + pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$",
      "i"
    );
    return (row: any) => {
      const v = readCol(row, column);
      return typeof v === "string" && re.test(v);
    };
  },
  sql: (..._args: any[]) => ({ __sql: true }),
};
// Make sql callable as both function and tagged template
(drizzleMock.sql as any).raw = (s: any) => s;
mock.module("drizzle-orm", () => drizzleMock);

mock.module(path.join(ROOT, "lib/embed.ts"), () => ({ embed: async () => Array(1536).fill(0) }));
mock.module(path.join(ROOT, "lib/embed"), () => ({ embed: async () => Array(1536).fill(0) }));

// Mock logger so tests do not try to ship to Axiom (which would throw without AXIOM_API_KEY).
const noopLogger = { debug() {}, info() {}, warn() {}, error() {} };
const loggerStub = {
  getLogger: () => noopLogger,
  bindRequestContext: () => {},
  serializeError: (err: unknown) => ({ message: err instanceof Error ? err.message : String(err) }),
  logger: noopLogger,
};
mock.module(path.join(ROOT, "lib/logger.ts"), () => loggerStub);
mock.module(path.join(ROOT, "lib/logger"), () => loggerStub);

// Mock auth: bypass DB lookup but still verify the API key hash matches a seeded user.
// This keeps tests close to real auth — invalid keys actually fail.
const authContext = new WeakMap<Request, { id: number; username: string; githubId: string | null }>();
const authMiddleware = async (req: Request) => {
  const { HttpError } = require(path.join(ROOT, "lib/handler.ts"));
  const { hashApiKey } = require(path.join(ROOT, "lib/crypto.ts"));
  const apiKey = req.headers.get("x-api-key");
  if (!apiKey) throw new HttpError(401, "Missing API key");
  const hash = await hashApiKey(apiKey);
  const user = fakeState.users.find((u) => u.apiKeyHash === hash);
  if (!user) throw new HttpError(401, "Invalid API key");
  authContext.set(req, {
    id: user.id,
    username: user.username,
    githubId: user.githubId ?? null,
  });
};

const authModule = {
  requireAuth: authMiddleware,
  getAuthUser: (req: Request) => authContext.get(req) ?? null,
};
mock.module(path.join(ROOT, "lib/middleware/auth.ts"), () => authModule);
mock.module(path.join(ROOT, "lib/middleware/auth"), () => authModule);
