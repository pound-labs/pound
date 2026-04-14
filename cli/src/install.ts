#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";

const dest = path.join(os.homedir(), ".claude", "skills", "pound", "SKILL.md");
const src = path.join(__dirname, "..", "SKILL.md");

if (fs.existsSync(dest)) {
  process.exit(0);
}

try {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log(`Pound skill installed to ${dest}`);
} catch (err: unknown) {
  // Non-fatal — user can install manually
  console.warn(`Could not install Pound skill file: ${err instanceof Error ? err.message : String(err)}`);
}
