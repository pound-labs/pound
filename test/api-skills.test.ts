import { describe, expect, test, beforeEach } from "bun:test";
import crypto from "crypto";
import { fakeState } from "./setup";

import { hashApiKey } from "../lib/crypto";
import { buildZip, isZip, hasSkillMdAtRoot, readSkillMdFromZip } from "../lib/bundle";
import createSkillHandler from "../api/v1/skills/create/index";
import getSkillHandler from "../api/v1/skills/[slug]/index";

const API_KEY = "test-api-key";

beforeEach(async () => {
  fakeState.skills.length = 0;
  fakeState.users.length = 0;
  fakeState.nextId = 1;
  fakeState.lastInsert = null;
  fakeState.lastUpdate = null;
  const userHash = await hashApiKey(API_KEY);
  fakeState.users.push({ id: 42, username: "tester", apiKeyHash: userHash, githubId: "gh-tester" });
});

function multipartRequest(
  url: string,
  fields: Record<string, string>,
  file?: { name: string; content: Buffer; type?: string }
): Request {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append("file", new Blob([file.content], { type: file.type ?? "application/zip" }), file.name);
  return new Request(url, {
    method: "POST",
    headers: { "x-api-key": API_KEY },
    body: fd,
  });
}

describe("POST /v1/skills/create — multipart ZIP upload", () => {
  test("accepts a multipart upload containing a ZIP with SKILL.md and stores the ZIP", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "# hello\n\nbody" }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "my-skill", isPublic: "true" },
      { name: "skill.zip", content: zip }
    );

    const res = await createSkillHandler(req);
    expect(res.status).toBe(200);

    const stored = fakeState.skills.find((s) => s.slug === "my-skill");
    expect(stored).toBeTruthy();
    expect(Buffer.isBuffer(stored!.bundle)).toBe(true);
    expect(isZip(stored!.bundle as Buffer)).toBe(true);
    expect(await hasSkillMdAtRoot(stored!.bundle as Buffer)).toBe(true);
  });

  test("rejects a multipart upload whose ZIP lacks a root SKILL.md", async () => {
    const zip = buildZip([{ name: "OTHER.md", data: "# nope" }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "no-skill-md", isPublic: "false" },
      { name: "skill.zip", content: zip }
    );

    const res = await createSkillHandler(req);
    expect(res.status).toBe(400);
    expect(fakeState.skills.find((s) => s.slug === "no-skill-md")).toBeUndefined();
  });

  test("rejects a non-ZIP file with 400", async () => {
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "not-a-zip", isPublic: "true" },
      { name: "skill.txt", content: Buffer.from("just plaintext"), type: "text/plain" }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(400);
  });

  test("rejects when file part is missing", async () => {
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "no-file", isPublic: "true" }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(400);
  });

  test("rejects a JSON body (legacy upload path is removed)", async () => {
    const req = new Request("http://localhost/v1/skills/create", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
      body: JSON.stringify({ slug: "legacy", content: "x", isPublic: false }),
    });
    const res = await createSkillHandler(req);
    expect(res.status).toBe(415);
    expect(fakeState.skills.find((s) => s.slug === "legacy")).toBeUndefined();
  });

  test("prefers filename over frontmatter when both are present", async () => {
    const md = "---\nname: My Code Reviewer\ndescription: Reviews PRs\n---\nbody";
    const zip = buildZip([{ name: "SKILL.md", data: md }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { isPublic: "false" },
      { name: "code-reviewer.zip", content: zip }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(200);
    expect(fakeState.skills.find((s) => s.slug === "code-reviewer")).toBeTruthy();
  });

  test("falls back to frontmatter name when filename is generic", async () => {
    const md = "---\nname: My Code Reviewer\ndescription: Reviews PRs\n---\nbody";
    const zip = buildZip([{ name: "SKILL.md", data: md }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { isPublic: "false" },
      { name: "skill.zip", content: zip } // generic filename → must fall through
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(200);
    expect(fakeState.skills.find((s) => s.slug === "my-code-reviewer")).toBeTruthy();
  });

  test("derives slug from filename when no slug and no frontmatter name", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "body without frontmatter" }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { isPublic: "false" },
      { name: "code-reviewer.zip", content: zip }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(200);
    expect(fakeState.skills.find((s) => s.slug === "code-reviewer")).toBeTruthy();
  });

  test("rejects when filename is generic and no other slug source is available", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "body without frontmatter" }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { isPublic: "false" },
      { name: "skill.zip", content: zip }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toMatch(/too generic/i);
    expect(body).toContain("--slug");
  });

  test("rejects a provided slug with uppercase letters, with a clear message", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "body" }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "MyCoolSkill", isPublic: "false" },
      { name: "anything.zip", content: zip }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(400);
    const body = await res.text();
    expect(body).toMatch(/lowercase letters, numbers, and single hyphens/);
  });

  test("rejects a bundle that exceeds SKILL_MAX_BYTES with a 413 and a sized message", async () => {
    const md = "x".repeat(10);
    // Random data — incompressible, so the resulting ZIP actually exceeds the limit.
    const zip = buildZip([
      { name: "SKILL.md", data: md },
      { name: "big.bin", data: crypto.randomBytes(6 * 1024 * 1024) },
    ]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "too-big", isPublic: "false" },
      { name: "too-big.zip", content: zip }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(413);
    const body = await res.text();
    expect(body).toContain("limit");
  });

  test("does not write `content` on insert (column stays null until the future removal)", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "# hi\n\nbody" }]);
    const req = multipartRequest(
      "http://localhost/v1/skills/create",
      { slug: "no-content-col", isPublic: "false" },
      { name: "skill-bundle.zip", content: zip }
    );
    const res = await createSkillHandler(req);
    expect(res.status).toBe(200);
    const stored = fakeState.skills.find((s) => s.slug === "no-content-col");
    expect(stored).toBeTruthy();
    expect(stored!.content).toBeNull();
    expect(fakeState.lastInsert).toBeTruthy();
    expect("content" in fakeState.lastInsert).toBe(false);
  });
});

describe("GET /v1/skills/:slug — returns ZIP blob", () => {
  test("returns the stored ZIP with Content-Type: application/zip", async () => {
    const zip = buildZip([{ name: "SKILL.md", data: "# hello\n\nbody" }]);
    fakeState.skills.push({
      id: 1,
      userId: 42,
      slug: "stored-zip",
      name: "stored-zip",
      description: null,
      isPublic: true,
      bundle: zip,
      content: null,
      fetchCount: 0,
    });

    const req = new Request("http://localhost/v1/skills/stored-zip", {
      method: "GET",
      headers: { "x-api-key": API_KEY },
    });
    const res = await getSkillHandler(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/zip");
    const buf = Buffer.from(await res.arrayBuffer());
    expect(isZip(buf)).toBe(true);
    expect(await readSkillMdFromZip(buf)).toBe("# hello\n\nbody");
  });

  test("returns 500 when a row has no bundle (i.e. migration script never ran)", async () => {
    fakeState.skills.push({
      id: 2,
      userId: 42,
      slug: "legacy-plain",
      name: "legacy-plain",
      description: null,
      isPublic: true,
      bundle: null,
      content: "legacy plaintext content",
      fetchCount: 0,
    });

    const req = new Request("http://localhost/v1/skills/legacy-plain", {
      method: "GET",
      headers: { "x-api-key": API_KEY },
    });
    const res = await getSkillHandler(req);
    expect(res.status).toBe(500);
  });

  test("returns 404 when the skill does not exist", async () => {
    const req = new Request("http://localhost/v1/skills/missing", {
      method: "GET",
      headers: { "x-api-key": API_KEY },
    });
    const res = await getSkillHandler(req);
    expect(res.status).toBe(404);
  });
});
