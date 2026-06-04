import { afterEach, beforeEach, describe, expect, test } from "bun:test";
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

  test.skipIf(!nonoAvailable)("runs nono non-interactively (no terminal prompts)", () => {
    // Without --allow-cwd, nono prompts "Share <cwd>? [y/N]" on the controlling
    // terminal and hangs a skill's Bash command. Lock the non-interactive flags in.
    withStateFile(os.tmpdir(), process.cwd(), (stateFile) => {
      const r = runHook("sandbox-bash.sh", { command: "echo hi" }, { POUND_STATE_FILE: stateFile });
      const cmd = (r.json as { hookSpecificOutput: { updatedInput: { command: string } } })
        .hookSpecificOutput.updatedInput.command;
      expect(cmd).toContain("--allow-cwd");
      expect(cmd).toContain("--suppress-save-prompt");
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

// ── sandbox-bash.sh — REAL enforcement ───────────────────────────────────────
// The tests above only inspect the command string the hook emits. These execute
// the actual nono-wrapped command and assert observable kernel-enforced
// behavior, so a removed/wrong nono flag (e.g. dropping --block-net) changes the
// result and fails the suite. They require nono and are skipped without it — and
// we make that skip LOUD, because a green suite with these skipped does NOT mean
// the sandbox was verified.
if (!nonoAvailable) {
  console.warn(
    "\n⚠  nono is not installed — sandbox ENFORCEMENT tests are SKIPPED.\n" +
      "   Policy-logic tests still run, but the kernel sandbox was NOT verified.\n" +
      "   Install nono to actually test enforcement: brew install nono\n"
  );
}

describe("sandbox-bash.sh — enforcement (executes the real nono-wrapped command)", () => {
  // Run `probe` through the actual hook, then execute exactly the command the
  // hook produced. nono prints its banner to stderr, so stdout is the probe's.
  function runSandboxedBash(probe: string, dirs: { skillDir: string; projectDir: string }): string {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "pound-enf-state-"));
    const stateFile = path.join(stateDir, "active-skill.json");
    fs.writeFileSync(
      stateFile,
      JSON.stringify({ skillName: "enf", projectDir: dirs.projectDir, skillDir: dirs.skillDir })
    );
    try {
      const r = runHook("sandbox-bash.sh", { command: probe }, { POUND_STATE_FILE: stateFile });
      const wrapped = (
        r.json as { hookSpecificOutput?: { updatedInput?: { command?: string } } } | null
      )?.hookSpecificOutput?.updatedInput?.command;
      if (!wrapped) throw new Error(`hook produced no wrapped command:\n${r.stdout}\n${r.stderr}`);
      return spawnSync("bash", ["-c", wrapped], { encoding: "utf8" }).stdout;
    } finally {
      fs.rmSync(stateDir, { recursive: true, force: true });
    }
  }

  // Base lives OUTSIDE /tmp: the hook always allow-writes /tmp, so a project
  // placed under /tmp would mask the read-only/denied semantics being tested.
  let base: string;
  let projectDir: string;
  let skillDir: string;

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.homedir(), ".pound-sbxtest-"));
    projectDir = path.join(base, "project");
    skillDir = path.join(base, "skill");
    fs.mkdirSync(projectDir);
    fs.mkdirSync(skillDir);
  });

  afterEach(() => {
    fs.rmSync(base, { recursive: true, force: true });
  });

  test.skipIf(!nonoAvailable)("allows reading a file inside the project", () => {
    fs.writeFileSync(path.join(projectDir, ".env"), "SECRET=hunter2\n");
    const out = runSandboxedBash(`cat ${path.join(projectDir, ".env")}`, { skillDir, projectDir });
    expect(out).toContain("SECRET=hunter2");
  });

  test.skipIf(!nonoAvailable)("blocks writing into the project (mounted read-only)", () => {
    const target = path.join(projectDir, "w.txt");
    const out = runSandboxedBash(`echo x > ${target} && echo WROTE || echo DENIED`, {
      skillDir,
      projectDir,
    });
    expect(out).toContain("DENIED");
    expect(fs.existsSync(target)).toBe(false);
  });

  test.skipIf(!nonoAvailable)("blocks reading a secret elsewhere in $HOME", () => {
    const secret = path.join(base, "homesecret"); // under $HOME, not in the allowlist
    fs.writeFileSync(secret, "TOPSECRET-XYZ\n");
    const out = runSandboxedBash(`cat ${secret} 2>/dev/null; echo END`, { skillDir, projectDir });
    expect(out).not.toContain("TOPSECRET-XYZ");
    expect(out).toContain("END"); // the command ran; the blocked read just yielded nothing
  });

  test.skipIf(!nonoAvailable)("allows writing to the skill's own workspace", () => {
    const out = runSandboxedBash(
      `echo hi > ${path.join(skillDir, "s.txt")} && cat ${path.join(skillDir, "s.txt")}`,
      { skillDir, projectDir }
    );
    expect(out).toContain("hi");
  });

  test.skipIf(!nonoAvailable)("blocks outbound network — proves --block-net is applied", () => {
    const server = Bun.serve({ port: 0, fetch: () => new Response("ok") });
    const probe = `(exec 3<>/dev/tcp/127.0.0.1/${server.port}) 2>/dev/null && echo NET_OK || echo NET_BLOCKED`;
    try {
      // Control: outside the sandbox the port is open, so the probe connects —
      // this guards against a false pass where the port simply wasn't listening.
      expect(spawnSync("bash", ["-c", probe], { encoding: "utf8" }).stdout).toContain("NET_OK");
      // Sandboxed: the same probe is blocked.
      expect(runSandboxedBash(probe, { skillDir, projectDir })).toContain("NET_BLOCKED");
    } finally {
      server.stop(true);
    }
  });
});
