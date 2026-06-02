import { describe, expect, test } from "bun:test";

import {
  ZIP_MAGIC,
  isZip,
  buildZip,
  hasSkillMdAtRoot,
  wrapPlaintextAsZip,
  readSkillMdFromZip,
  listZipEntries,
} from "./bundle";

describe("isZip", () => {
  test("returns true for buffers starting with PK\\x03\\x04", () => {
    const buf = Buffer.concat([ZIP_MAGIC, Buffer.from("more data")]);
    expect(isZip(buf)).toBe(true);
  });

  test("returns false for plaintext", () => {
    expect(isZip(Buffer.from("# Skill\n\nHello world"))).toBe(false);
  });

  test("returns false for buffers shorter than 4 bytes", () => {
    expect(isZip(Buffer.from([0x50, 0x4b]))).toBe(false);
    expect(isZip(Buffer.alloc(0))).toBe(false);
  });
});

describe("buildZip / listZipEntries", () => {
  test("builds a valid ZIP that contains the requested files", async () => {
    const buf = buildZip([
      { name: "SKILL.md", data: "# Hello" },
      { name: "setup.sh", data: "#!/bin/sh\necho hi\n" },
    ]);
    expect(isZip(buf)).toBe(true);
    const names = await listZipEntries(buf);
    expect(names.sort()).toEqual(["SKILL.md", "setup.sh"]);
  });
});

describe("wrapPlaintextAsZip", () => {
  test("produces a ZIP containing a single SKILL.md with the input content", async () => {
    const buf = wrapPlaintextAsZip("hello world");
    expect(isZip(buf)).toBe(true);
    const names = await listZipEntries(buf);
    expect(names).toEqual(["SKILL.md"]);
    const content = await readSkillMdFromZip(buf);
    expect(content).toBe("hello world");
  });
});

describe("hasSkillMdAtRoot", () => {
  test("true when SKILL.md is at the root", async () => {
    const buf = buildZip([{ name: "SKILL.md", data: "x" }]);
    expect(await hasSkillMdAtRoot(buf)).toBe(true);
  });

  test("false when SKILL.md is in a subdirectory", async () => {
    const buf = buildZip([{ name: "subdir/SKILL.md", data: "x" }]);
    expect(await hasSkillMdAtRoot(buf)).toBe(false);
  });

  test("false when SKILL.md is missing", async () => {
    const buf = buildZip([{ name: "OTHER.md", data: "x" }]);
    expect(await hasSkillMdAtRoot(buf)).toBe(false);
  });

  test("case-sensitive — skill.md is not SKILL.md", async () => {
    const buf = buildZip([{ name: "skill.md", data: "x" }]);
    expect(await hasSkillMdAtRoot(buf)).toBe(false);
  });

  test("false for non-ZIP input", async () => {
    expect(await hasSkillMdAtRoot(Buffer.from("not a zip"))).toBe(false);
  });
});

describe("readSkillMdFromZip", () => {
  test("returns the SKILL.md content", async () => {
    const buf = buildZip([
      { name: "SKILL.md", data: "# title\n\nbody" },
      { name: "setup.sh", data: "x" },
    ]);
    expect(await readSkillMdFromZip(buf)).toBe("# title\n\nbody");
  });

  test("returns null if SKILL.md is absent", async () => {
    const buf = buildZip([{ name: "OTHER.md", data: "x" }]);
    expect(await readSkillMdFromZip(buf)).toBeNull();
  });
});
