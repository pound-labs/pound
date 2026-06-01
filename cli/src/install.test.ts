import { describe, expect, test } from "bun:test";

import { HOOK_COMMAND, HOOK_EVENT, installHookInto, installPermissionsInto } from "./install";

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

