export const config = { runtime: "edge" };

import { z } from "zod";

const querySchema = z.object({
  q: z.string().min(1),
});

// TODO: replace with real vector DB search
const MOCK_RESULTS = [
  { slug: "product-manager", description: "Product management workflows and templates" },
  { slug: "engineer", description: "Software engineering best practices" },
];

const MISSING_QUERY = `# 400 — Missing Search Query

Provide a \`q\` query parameter with a search term.

**Example:** \`/api/skills?q=skill that can help me plan a product feature\`

Try rephrasing your search and include a description of what the skill should help with.
`;

export default async function handler(req: Request) {
  if (req.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const url = new URL(req.url);
  const parsed = querySchema.safeParse({ q: url.searchParams.get("q") });

  if (!parsed.success) {
    return new Response(MISSING_QUERY, {
      status: 400,
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }

  return new Response(JSON.stringify({ results: MOCK_RESULTS }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
