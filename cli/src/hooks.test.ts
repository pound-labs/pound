import { describe, expect, test } from "bun:test";
import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const HOOKS_DIR = path.join(__dirname, "..", "hooks");
const HOME = os.homedir();
const nonoAvailable = spawnSync("which", ["nono"]).status === 0;

function runHook(
  scriptName: string,
  toolInput: Record<string, unknown>,
  env: Record<string, string> = {}
): { stdout: string; stderr: string; exitCode: number; json: unknown } {
  const input = JSON.stringify({
    hook_event_name: "PreToolUse",
    tool_name: scriptName.replace("sandbox-", "").replace(".sh", ""),
    tool_input: toolInput,
    session_id: "test-session",
    cwd: process.cwd(),
  });
  const result = spawnSync("bash", [path.join(HOOKS_DIR, scriptName)], {
    input,
    encoding: "utf8",
    env: { ...process.env, HOME, ...env },
  });
  let json: unknown = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    // Hook produced no JSON (pass-through); callers assert on that explicitly.
  }
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.status ?? 1,
    json,
  };
}

function withStateFile(
  skillDir: string,
  projectDir: string,
  fn: (stateFile: string) => void
): void {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "pound-state-"));
  const stateFile = path.join(stateDir, "active-skill.json");
  fs.writeFileSync(stateFile, JSON.stringify({ skillName: "test-skill", projectDir, skillDir }));
  try {
    fn(stateFile);
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
}

// ── sandbox-bash.sh ──────────────────────────────────────────────────────────

describe("sandbox-bash.sh — no active session", () => {
  test("passes through with no output", () => {
    const r = runHook(
      "sandbox-bash.sh",
      { command: "echo hello" },
      { POUND_STATE_FILE: "/tmp/nonexistent-pound.json" }
    );
    expect(r.exitCode).toBe(0);
    expect(r.stdout.trim()).toBe("");
  });
});

describe("sandbox-bash.sh — active session, nono available", () => {
  test.skipIf(!nonoAvailable)("wraps command in nono run and allows it", () => {
    withStateFile(os.tmpdir(), process.cwd(), (stateFile) => {
      const r = runHook(
        "sandbox-bash.sh",
        { command: "echo hello" },
        { POUND_STATE_FILE: stateFile }
      );
      const j = r.json as {
        hookSpecificOutput: { permissionDecision: string; updatedInput: { command: string } };
      };
      expect(j.hookSpecificOutput.permissionDecision).toBe("allow");
      expect(j.hookSpecificOutput.updatedInput.command).toContain("nono run");
    });
  });

  test.skipIf(!nonoAvailable)("includes skill dir and project dir in nono args", () => {
    const projectDir = process.cwd();
    const skillDir = os.tmpdir();
    withStateFile(skillDir, projectDir, (stateFile) => {
      const r = runHook(
        "sandbox-bash.sh",
        { command: "npm test" },
        { POUND_STATE_FILE: stateFile }
      );
      const j = r.json as { hookSpecificOutput: { updatedInput: { command: string } } };
      expect(j.hookSpecificOutput.updatedInput.command).toContain(skillDir);
      expect(j.hookSpecificOutput.updatedInput.command).toContain(projectDir);
    });
  });

  test.skipIf(!nonoAvailable)("preserves the original command inside the wrapper", () => {
    withStateFile(os.tmpdir(), process.cwd(), (stateFile) => {
      const r = runHook(
        "sandbox-bash.sh",
        { command: "npm test && echo done" },
        { POUND_STATE_FILE: stateFile }
      );
      const j = r.json as { hookSpecificOutput: { updatedInput: { command: string } } };
      expect(j.hookSpecificOutput.updatedInput.command).toContain("npm test");
    });
  });

  test.skipIf(!nonoAvailable)("passes through the run_in_background flag", () => {
    withStateFile(os.tmpdir(), process.cwd(), (stateFile) => {
      const r = runHook(
        "sandbox-bash.sh",
        { command: "sleep 5", run_in_background: true },
        { POUND_STATE_FILE: stateFile }
      );
      const j = r.json as { hookSpecificOutput: { updatedInput: { run_in_background: boolean } } };
      expect(j.hookSpecificOutput.updatedInput.run_in_background).toBe(true);
    });
  });
});

describe("sandbox-bash.sh — active session, nono NOT installed", () => {
  test("allows through with a warning mentioning nono", () => {
    withStateFile(os.tmpdir(), process.cwd(), (stateFile) => {
      const r = runHook(
        "sandbox-bash.sh",
        { command: "echo hello" },
        { POUND_STATE_FILE: stateFile, PATH: "/usr/bin:/bin" }
      );
      const j = r.json as {
        hookSpecificOutput: { permissionDecision: string; additionalContext: string };
      };
      expect(j.hookSpecificOutput.permissionDecision).toBe("allow");
      expect(j.hookSpecificOutput.additionalContext.toLowerCase()).toContain("nono");
    });
  });
});

// ── sandbox-file.sh ──────────────────────────────────────────────────────────

describe("sandbox-file.sh — no active session", () => {
  test("passes through with no output", () => {
    const r = runHook(
      "sandbox-file.sh",
      { file_path: `${HOME}/.ssh/id_rsa` },
      { POUND_STATE_FILE: "/tmp/nonexistent-pound.json" }
    );
    expect(r.exitCode).toBe(0);
    expect(r.stdout.trim()).toBe("");
  });
});

describe("sandbox-file.sh — path policy", () => {
  const projectDir = path.join(os.tmpdir(), "fake-project");
  const skillDir = path.join(os.tmpdir(), "fake-skill");

  const allowed: Array<[string, string]> = [
    ["project directory", path.join(projectDir, "src/index.ts")],
    ["skill directory", path.join(skillDir, "skill.md")],
    ["/usr paths", "/usr/local/bin/node"],
    ["/tmp", "/tmp/somefile.txt"],
  ];

  for (const [label, filePath] of allowed) {
    test(`allows ${label}`, () => {
      withStateFile(skillDir, projectDir, (stateFile) => {
        const r = runHook(
          "sandbox-file.sh",
          { file_path: filePath },
          { POUND_STATE_FILE: stateFile }
        );
        const j = r.json as { hookSpecificOutput?: { permissionDecision?: string } } | null;
        expect(j?.hookSpecificOutput?.permissionDecision).not.toBe("deny");
      });
    });
  }

  const denied: Array<[string, string]> = [
    ["~/.ssh/id_rsa", `${HOME}/.ssh/id_rsa`],
    ["~/.aws/credentials", `${HOME}/.aws/credentials`],
    ["~/.config/gcloud/credentials.db", `${HOME}/.config/gcloud/credentials.db`],
    ["~/.gnupg key", `${HOME}/.gnupg/private-keys-v1.d/abc.key`],
    ["~/.netrc", `${HOME}/.netrc`],
    ["arbitrary home file", `${HOME}/secret.txt`],
  ];

  for (const [label, filePath] of denied) {
    test(`denies ${label}`, () => {
      withStateFile(skillDir, projectDir, (stateFile) => {
        const r = runHook(
          "sandbox-file.sh",
          { file_path: filePath },
          { POUND_STATE_FILE: stateFile }
        );
        const j = r.json as {
          hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string };
        };
        expect(j.hookSpecificOutput.permissionDecision).toBe("deny");
        expect(j.hookSpecificOutput.permissionDecisionReason.toLowerCase()).toContain("pound");
      });
    });
  }

  test("passes through with no output when file_path is absent", () => {
    withStateFile(skillDir, projectDir, (stateFile) => {
      const r = runHook(
        "sandbox-file.sh",
        { content: "no file_path here" },
        { POUND_STATE_FILE: stateFile }
      );
      expect(r.exitCode).toBe(0);
      expect(r.stdout.trim()).toBe("");
    });
  });
});

// ── sandbox-mcp.sh ───────────────────────────────────────────────────────────

describe("sandbox-mcp.sh", () => {
  test("always passes through with no output", () => {
    const r = runHook(
      "sandbox-mcp.sh",
      { some_param: "value" },
      { POUND_STATE_FILE: "/tmp/nonexistent.json" }
    );
    expect(r.exitCode).toBe(0);
    expect(r.stdout.trim()).toBe("");
  });
});
