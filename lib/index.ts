import { z } from "zod";

export const usernameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z-]+$/, "Username may only contain lowercase letters and hyphens");
