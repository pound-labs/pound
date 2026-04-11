export const config = { runtime: "edge" };

import { z } from "zod";
import { createHandler } from "../../lib/handler";
import { requireAuth } from "../../lib/middleware/auth";

const querySchema = z.object({
  q: z.string().min(1, "Query parameter 'q' is required"),
});

// TODO: replace with real vector DB search
const MOCK_RESULTS = [
  { slug: "product-manager", description: "Product management workflows and templates" },
  { slug: "engineer", description: "Software engineering best practices" },
];

export default createHandler({
  method: "GET",
  middleware: [requireAuth],
  schema: querySchema,
  parseInput: (req) => ({ q: new URL(req.url).searchParams.get("q") }),
  handle: async () => ({ results: MOCK_RESULTS }),
});
