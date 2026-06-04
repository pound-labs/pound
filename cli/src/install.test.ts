import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";

import {
  HOOK_COMMAND,
  HOOK_EVENT,
  SANDBOX_HOOK_EVENT,
  installHookInto,
  installHooks,
  installPermissionsInto,
  installSandboxHooksInto,
} from "./install";

describe("installPermissionsInto", () => {
  test("adds Bash(pound *) to an empty settings object", () => {
    const next = installPermissionsInto({});
    expect(next.permissions?.allow).toEqual(["Bash(pound *)"]);
  });

  test("preserves existing permissions", () => {
    const next = installPermissionsInto({
      permissions: { allow: ["Bash(git *)"] },
    });
    expect(next.permissions?.allow).toEqual(["Bash(git *)", "Bash(pound *)"]);
  });

  test("is idempotent — does not double-add", () => {
    const once = installPermissionsInto({});
    const twice = installPermissionsInto(once);
    expect(twice.permissions?.allow).toEqual(["Bash(pound *)"]);
  });
});

describe("installHookInto", () => {
  test("adds a SessionEnd hook to empty settings", () => {
    const next = installHookInto({});
    expect(next.hooks?.[HOOK_EVENT]).toEqual([
      { hooks: [{ type: "command", command: HOOK_COMMAND }] },
    ]);
  });

  test("preserves existing SessionEnd hooks from other tools", () => {
    const next = installHookInto({
      hooks: {
        [HOOK_EVENT]: [{ hooks: [{ type: "command", command: "other-tool cleanup" }] }],
      },
    });
    const groups = next.hooks?.[HOOK_EVENT] ?? [];
    expect(groups).toHaveLength(2);
    expect(groups[0]?.hooks[0]?.command).toBe("other-tool cleanup");
    expect(groups[1]?.hooks[0]?.command).toBe(HOOK_COMMAND);
  });

  test("preserves hooks for other events", () => {
    const next = installHookInto({
      hooks: {
        SessionStart: [{ hooks: [{ type: "command", command: "other-tool start" }] }],
      },
    });
    expect(next.hooks?.SessionStart?.[0]?.hooks[0]?.command).toBe("other-tool start");
    expect(next.hooks?.[HOOK_EVENT]?.[0]?.hooks[0]?.command).toBe(HOOK_COMMAND);
  });

  test("is idempotent — does not double-add", () => {
    const once = installHookInto({});
    const twice = installHookInto(once);
    expect(twice.hooks?.[HOOK_EVENT]).toHaveLength(1);
  });
});

describe("installHooks", () => {
  const hooksSrcDir = path.join(__dirname, "..", "hooks");
  let tmpDir: string;
  let hooksDestDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pound-installhooks-test-"));
    hooksDestDir = path.join(tmpDir, "hooks");
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test("creates the hooks directory if it does not exist", () => {
    installHooks(hooksDestDir, hooksSrcDir);
    expect(fs.existsSync(hooksDestDir)).toBe(true);
  });

  test("copies all three hook scripts", () => {
    installHooks(hooksDestDir, hooksSrcDir);
    const files = fs.readdirSync(hooksDestDir);
    expect(files).toContain("sandbox-bash.sh");
    expect(files).toContain("sandbox-file.sh");
    expect(files).toContain("sandbox-mcp.sh");
  });

  test("makes hook scripts executable", () => {
    installHooks(hooksDestDir, hooksSrcDir);
    for (const file of ["sandbox-bash.sh", "sandbox-file.sh", "sandbox-mcp.sh"]) {
      const mode = fs.statSync(path.join(hooksDestDir, file)).mode;
      expect(mode & 0o100).toBeGreaterThan(0);
    }
  });

  test("is idempotent — calling twice does not throw", () => {
    expect(() => {
      installHooks(hooksDestDir, hooksSrcDir);
      installHooks(hooksDestDir, hooksSrcDir);
    }).not.toThrow();
  });
});

describe("installSandboxHooksInto", () => {
  const destDir = "/home/u/.claude/skills/pound/hooks";

  test("adds a Bash hook pointing to sandbox-bash.sh", () => {
    const next = installSandboxHooksInto({}, destDir);
    const bash = next.hooks?.[SANDBOX_HOOK_EVENT]?.find((g) => g.matcher === "Bash");
    expect(bash?.hooks[0]?.command).toBe(path.join(destDir, "sandbox-bash.sh"));
  });

  test("adds a Read|Write|Edit|MultiEdit hook", () => {
    const next = installSandboxHooksInto({}, destDir);
    const file = next.hooks?.[SANDBOX_HOOK_EVENT]?.find(
      (g) => g.matcher === "Read|Write|Edit|MultiEdit"
    );
    expect(file?.hooks[0]?.command).toBe(path.join(destDir, "sandbox-file.sh"));
  });

  test("adds an mcp__.* hook", () => {
    const next = installSandboxHooksInto({}, destDir);
    const mcp = next.hooks?.[SANDBOX_HOOK_EVENT]?.find((g) => g.matcher === "mcp__.*");
    expect(mcp?.hooks[0]?.command).toBe(path.join(destDir, "sandbox-mcp.sh"));
  });

  test("preserves existing settings and other hook events", () => {
    const next = installSandboxHooksInto(
      {
        permissions: { allow: ["Bash(git *)"] },
        hooks: { [HOOK_EVENT]: [{ hooks: [{ type: "command", command: HOOK_COMMAND }] }] },
      },
      destDir
    );
    expect(next.permissions?.allow).toEqual(["Bash(git *)"]);
    expect(next.hooks?.[HOOK_EVENT]?.[0]?.hooks[0]?.command).toBe(HOOK_COMMAND);
    expect(next.hooks?.[SANDBOX_HOOK_EVENT]).toHaveLength(3);
  });

  test("is idempotent — calling twice does not duplicate hooks", () => {
    const once = installSandboxHooksInto({}, destDir);
    const twice = installSandboxHooksInto(once, destDir);
    const bashHooks = (twice.hooks?.[SANDBOX_HOOK_EVENT] ?? []).filter((g) => g.matcher === "Bash");
    expect(bashHooks).toHaveLength(1);
    expect(twice.hooks?.[SANDBOX_HOOK_EVENT]).toHaveLength(3);
  });

  test("preserves a pre-existing PreToolUse hook from another tool", () => {
    const next = installSandboxHooksInto(
      {
        hooks: {
          [SANDBOX_HOOK_EVENT]: [
            { matcher: "Bash", hooks: [{ type: "command", command: "other-tool guard" }] },
          ],
        },
      },
      destDir
    );
    const bashGroups = (next.hooks?.[SANDBOX_HOOK_EVENT] ?? []).filter((g) => g.matcher === "Bash");
    // Our Bash hook is added alongside the foreign one (both run on match).
    expect(bashGroups).toHaveLength(2);
    expect(bashGroups[0]?.hooks[0]?.command).toBe("other-tool guard");
    expect(bashGroups[1]?.hooks[0]?.command).toBe(path.join(destDir, "sandbox-bash.sh"));
  });
});
