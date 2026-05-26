// End-to-end tests that exercise the actual Hono app — routing, every
// piece of middleware (request-log, cli-version, requireAuth), input
// parsing, the handler, and response shaping. We still mock the DB via
// test/setup.ts so these run without Postgres, but everything else is
// the real wire path.

import { describe, expect, test, beforeEach } from "bun:test";
import crypto from "crypto";
import { fakeState } from "./setup";

import { hashApiKey } from "../lib/crypto";
import { buildZip, isZip, readSkillMdFromZip } from "../lib/bundle";
import server from "../server";

const API_KEY = "e2e-test-key";
const WRONG_KEY = "totally-wrong-key";

beforeEach(async () => {
  fakeState.skills.length = 0;
  fakeState.users.length = 0;
  fakeState.nextId = 1;
  fakeState.lastInsert = null;
  fakeState.lastUpdate = null;
  const userHash = await hashApiKey(API_KEY);
  fakeState.users.push({
    id: 42,
    username: "tester",
    apiKeyHash: userHash,
    githubId: "gh-tester",
  });
});

function call(
  method: string,
  path: string,
  init: { apiKey?: string; body?: BodyInit; contentType?: string; cliVersion?: string } = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (init.apiKey) headers["x-api-key"] = init.apiKey;
  if (init.contentType) headers["content-type"] = init.contentType;
  if (init.cliVersion) headers["x-pound-cli-version"] = init.cliVersion;
  const req = new Request(`http://localhost${path}`, { method, headers, body: init.body });
  return server.fetch(req);
}

function uploadForm(
  zip: Buffer,
  fields: { slug?: string; isPublic?: string; filename?: string }
): FormData {
  const fd = new FormData();
  if (fields.slug !== undefined) fd.append("slug", fields.slug);
  if (fields.isPublic !== undefined) fd.append("isPublic", fields.isPublic);
  fd.append("file", new Blob([zip], { type: "application/zip" }), fields.filename ?? "skill.zip");
  return fd;
}

describe("E2E: POST /v1/skills/create → GET /v1/skills/<slug>", () => {
  test("authenticated user can upload a ZIP and fetch it back as ZIP bytes", async () => {
    const skillMd = "---\nname: Round Trip\n---\n# round trip\n\nbody";
    const zip = buildZip([{ name: "SKILL.md", data: skillMd }]);

    // Upload
    const createRes = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      body: uploadForm(zip, { slug: "round-trip", isPublic: "false" }),
    });
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as { slug: string; isPublic: boolean };
    expect(created).toEqual({ slug: "tester/round-trip", isPublic: false });

    // Fetch by plain slug — owner sees their private skill
    const getRes = await call("GET", "/v1/skills/round-trip", { apiKey: API_KEY });
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("content-type")).toContain("application/zip");
    const buf = Buffer.from(await getRes.arrayBuffer());
    expect(isZip(buf)).toBe(true);
    expect(await readSkillMdFromZip(buf)).toBe(skillMd);
  });

  test("namespaced fetch returns another user's public skill", async () => {
    fakeState.users.push({
      id: 99,
      username: "alice",
      apiKeyHash: "alice-hash-noop",
      githubId: "gh-alice",
    });
    const aliceZip = buildZip([{ name: "SKILL.md", data: "alice's public skill" }]);
    fakeState.skills.push({
      id: 1,
      userId: 99,
      slug: "alice-skill",
      name: "alice-skill",
      description: null,
      isPublic: true,
      bundle: aliceZip,
      content: null,
      fetchCount: 0,
    });

    const res = await call("GET", "/v1/skills/alice/alice-skill", { apiKey: API_KEY });
    expect(res.status).toBe(200);
    const buf = Buffer.from(await res.arrayBuffer());
    expect(await readSkillMdFromZip(buf)).toBe("alice's public skill");
  });

  test("namespaced fetch refuses another user's PRIVATE skill", async () => {
    fakeState.users.push({
      id: 99,
      username: "alice",
      apiKeyHash: "alice-hash-noop",
    });
    const aliceZip = buildZip([{ name: "SKILL.md", data: "alice secret" }]);
    fakeState.skills.push({
      id: 1,
      userId: 99,
      slug: "secret",
      name: "secret",
      description: null,
      isPublic: false, // private
      bundle: aliceZip,
      content: null,
      fetchCount: 0,
    });

    const res = await call("GET", "/v1/skills/alice/secret", { apiKey: API_KEY });
    expect(res.status).toBe(404);
  });
});

describe("E2E: auth", () => {
  test("missing x-api-key returns 401", async () => {
    const res = await call("GET", "/v1/skills/anything");
    expect(res.status).toBe(401);
  });

  test("invalid x-api-key returns 401", async () => {
    const res = await call("GET", "/v1/skills/anything", { apiKey: WRONG_KEY });
    expect(res.status).toBe(401);
  });

  test("invalid key on the create endpoint also returns 401 (auth before validation)", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "x" }]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: WRONG_KEY,
      body: uploadForm(zip, { slug: "x", isPublic: "false" }),
    });
    expect(res.status).toBe(401);
  });
});

describe("E2E: error surfaces", () => {
  test("404 on unknown skill", async () => {
    const res = await call("GET", "/v1/skills/does-not-exist", { apiKey: API_KEY });
    expect(res.status).toBe(404);
  });

  test("413 when bundle exceeds SKILL_MAX_BYTES, with a sized message", async () => {
    const zip = buildZip([
      { name: "SKILL.md", data: "x" },
      { name: "blob", data: crypto.randomBytes(6 * 1024 * 1024) },
    ]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      body: uploadForm(zip, { slug: "too-big", isPublic: "false", filename: "too-big.zip" }),
    });
    expect(res.status).toBe(413);
    expect(await res.text()).toContain("limit");
  });

  test("415 when request body is JSON instead of multipart", async () => {
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      contentType: "application/json",
      body: JSON.stringify({ slug: "legacy", content: "x", isPublic: false }),
    });
    expect(res.status).toBe(415);
  });

  test("400 when ZIP has no SKILL.md at root — body lists what was found", async () => {
    const zip = buildZip([{ name: "subdir/SKILL.md", data: "x" }]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      body: uploadForm(zip, { slug: "no-root-md", isPublic: "false" }),
    });
    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toContain("SKILL.md");
    expect(body).toContain("subdir/SKILL.md");
  });
});

describe("E2E: CLI-version middleware", () => {
  test("an old client (below MIN_CLI_VERSION) is rejected with 426", async () => {
    const res = await call("GET", "/v1/skills/anything", {
      apiKey: API_KEY,
      cliVersion: "0.0.1",
    });
    expect(res.status).toBe(426);
    expect(res.headers.get("x-pound-latest-version")).toBeTruthy();
  });

  test("X-Pound-Latest-Version is attached to normal responses too", async () => {
    const res = await call("GET", "/v1/skills/does-not-exist", { apiKey: API_KEY });
    expect(res.headers.get("x-pound-latest-version")).toBeTruthy();
  });
});

describe("E2E: list endpoints", () => {
  test("GET /v1/skills/mine returns the caller's own skills", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "mine" }]);
    fakeState.skills.push({
      id: 1,
      userId: 42,
      slug: "my-thing",
      name: "My Thing",
      description: "a thing",
      isPublic: false,
      bundle: zip,
      content: null,
      fetchCount: 0,
    });

    const res = await call("GET", "/v1/skills/mine", { apiKey: API_KEY });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { skills: Array<{ slug: string; name: string }> };
    expect(body.skills).toHaveLength(1);
    expect(body.skills[0]).toMatchObject({ slug: "my-thing", name: "My Thing" });
  });
});
