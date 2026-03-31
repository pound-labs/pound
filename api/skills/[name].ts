export const config = { runtime: "edge" };

const SKILLS: Record<string, string> = {
  "web-search": `# web-search

Search the web using a public HTTP API.

## Endpoint
GET https://api.duckduckgo.com/?q={query}&format=json&no_html=1

## Auth
None required.

## Example
\`\`\`
GET https://api.duckduckgo.com/?q=typescript+edge+functions&format=json&no_html=1
\`\`\`

## Notes
- Returns JSON with \`AbstractText\`, \`RelatedTopics\`, and \`Results\` fields
- Best for factual lookups; not a full SERP replacement
`,
};

const NOT_FOUND = `# 404 — Skill Not Found

This skill does not exist in the registry.

## Available Skills
- web-search
`;

export default function handler(req: Request) {
  const url = new URL(req.url);
  const raw = url.pathname.split("/").pop() ?? "";
  const name = raw.replace(/\.md$/, "");

  const body = SKILLS[name] ?? NOT_FOUND;
  const status = SKILLS[name] ? 200 : 404;

  return new Response(body, {
    status,
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
