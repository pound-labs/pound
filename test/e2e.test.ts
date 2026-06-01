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
): Promise<Response> | Response {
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
  fd.append(
    "file",
    new Blob([new Uint8Array(zip)], { type: "application/zip" }),
    fields.filename ?? "skill.zip"
  );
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
    expect(await res.text()).toBe(
      "# 404 — **alice/secret** does not exist in the Pound registry.\n\nTry searching for a similar skill with `#search <query>`.\n"
    );
  });
});

describe("E2E: auth", () => {
  test("missing x-api-key returns 401", async () => {
    const res = await call("GET", "/v1/skills/anything");
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("# 401 — Missing API key\n");
  });

  test("invalid x-api-key returns 401", async () => {
    const res = await call("GET", "/v1/skills/anything", { apiKey: WRONG_KEY });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("# 401 — Invalid API key\n");
  });

  test("invalid key on the create endpoint also returns 401 (auth before validation)", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "x" }]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: WRONG_KEY,
      body: uploadForm(zip, { slug: "x", isPublic: "false" }),
    });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("# 401 — Invalid API key\n");
  });
});

describe("E2E: error surfaces", () => {
  test("404 on unknown skill names the slug and points at #search", async () => {
    const res = await call("GET", "/v1/skills/does-not-exist", { apiKey: API_KEY });
    expect(res.status).toBe(404);
    expect(await res.text()).toBe(
      "# 404 — **does-not-exist** does not exist in the Pound registry.\n\nTry searching for a similar skill with `#search <query>`.\n"
    );
  });

  test("413 with sized message names current and max bundle size", async () => {
    // Random data — incompressible, so the resulting ZIP actually exceeds the limit (limit is 80MB)
    const zip = buildZip([
      { name: "SKILL.md", data: "x" },
      { name: "blob", data: crypto.randomBytes(81 * 1024 * 1024) },
    ]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      body: uploadForm(zip, { slug: "too-big", isPublic: "false", filename: "too-big.zip" }),
    });
    expect(res.status).toBe(413);
    // Size is dynamic (depends on compression); the rest of the message is fixed.
    expect(await res.text()).toMatch(
      /^# 413 — Skill bundle is [\d.]+MB, which exceeds the [\d.]+MB limit\. Trim large dependencies, remove binary assets, or split the skill into a smaller core\.\n$/
    );
  });

  test("415 on JSON body tells the user to use the CLI", async () => {
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      contentType: "application/json",
      body: JSON.stringify({ slug: "legacy", content: "x", isPublic: false }),
    });
    expect(res.status).toBe(415);
    expect(await res.text()).toBe(
      "# 415 — This endpoint expects a file upload, not JSON. Use `pound add <bundle.zip> --public|--private` — the CLI handles the upload for you.\n"
    );
  });

  test("400 when ZIP has no SKILL.md at root — body lists what was found", async () => {
    const zip = buildZip([{ name: "subdir/SKILL.md", data: "x" }]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      body: uploadForm(zip, { slug: "no-root-md", isPublic: "false" }),
    });
    expect(res.status).toBe(400);
    expect(await res.text()).toBe(
      "# 400 — Your skill bundle must contain a file named `SKILL.md` at the top level of the ZIP. Files found inside: subdir/SKILL.md. Make sure `SKILL.md` exists and isn't tucked inside a folder.\n"
    );
  });

  test("400 when uploaded file isn't a ZIP", async () => {
    const fd = new FormData();
    fd.append("slug", "not-a-zip");
    fd.append("isPublic", "false");
    fd.append("file", new Blob([Buffer.from("not a zip")], { type: "text/plain" }), "skill.txt");
    const res = await call("POST", "/v1/skills/create", { apiKey: API_KEY, body: fd });
    expect(res.status).toBe(400);
    expect(await res.text()).toBe(
      "# 400 — Uploaded file isn't a valid ZIP archive. Make sure you're uploading a `.zip` file — the Pound skill packages your files into a ZIP automatically.\n"
    );
  });

  test("400 when the `file` field is missing", async () => {
    const fd = new FormData();
    fd.append("slug", "missing-file");
    fd.append("isPublic", "false");
    const res = await call("POST", "/v1/skills/create", { apiKey: API_KEY, body: fd });
    expect(res.status).toBe(400);
    expect(await res.text()).toBe(
      "# 400 — No skill file was attached. Make sure you're uploading a `.zip` bundle containing your skill.\n"
    );
  });

  test("403 when public upload is attempted by an anonymous (no GitHub) user", async () => {
    // Replace seeded user with one that has no githubId
    fakeState.users.length = 0;
    const hash = await hashApiKey(API_KEY);
    fakeState.users.push({ id: 42, username: "anon", apiKeyHash: hash });

    const zip = buildZip([{ name: "SKILL.md", data: "x" }]);
    const res = await call("POST", "/v1/skills/create", {
      apiKey: API_KEY,
      body: uploadForm(zip, { slug: "anon-public", isPublic: "true" }),
    });
    expect(res.status).toBe(403);
    expect(await res.text()).toBe(
      "# 403 — Public skills require a GitHub account. Run `pound signup` to publish publicly, or upload this skill as `--private`.\n"
    );
  });
});

describe("E2E: CLI-version middleware", () => {
  test("426 names the client version and the minimum supported", async () => {
    const res = await call("GET", "/v1/skills/anything", {
      apiKey: API_KEY,
      cliVersion: "0.0.1",
    });
    expect(res.status).toBe(426);
    expect(res.headers.get("x-pound-latest-version")).toBeTruthy();
    expect(await res.text()).toBe(
      "# 426 — Upgrade Required\n\nCLI version 0.0.1 is below the minimum supported version (0.1.0).\n"
    );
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
