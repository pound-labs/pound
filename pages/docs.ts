import { marked } from "marked";
import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import path from "path";

const DOCS_DIR = fileURLToPath(new URL("../docs", import.meta.url));

// GitHub-style heading slugs so in-page anchor links (e.g. a TOC linking to
// `#how-skills-are-stored`) resolve — marked emits no heading ids by default.
const slugifyHeading = (s: string): string =>
  s
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");

marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      return `<h${depth} id="${slugifyHeading(text)}">${text}</h${depth}>\n`;
    },
  },
});

const PAGES: Record<string, string> = {
  "what-is-pound": "What is pound?",
  "quick-start": "Quickstart",
  "getting-started": "Getting Started",
  "how-to-use": "Commands",
  skills: "Skills",
  sandboxing: "Sandboxing",
  cli: "CLI",
  "coming-soon": "Coming Soon",
};

// In-page sections to surface as indented sidebar sub-links. The `id`s must
// match the heading slugs produced by `slugifyHeading` for that page.
const SUBNAV: Record<string, Array<{ id: string; title: string }>> = {
  sandboxing: [
    { id: "how-it-works", title: "How it works" },
    { id: "requirement-install-nono", title: "Install nono" },
    { id: "what-the-sandbox-protects-against", title: "What it protects against" },
    { id: "what-the-sandbox-does-not-cover", title: "What it doesn't cover" },
  ],
  cli: [
    { id: "account", title: "Account" },
    { id: "skills", title: "Skills" },
    { id: "maintenance", title: "Maintenance" },
    { id: "how-skills-are-stored", title: "How skills are stored" },
  ],
};

const SHARED_HEAD = `
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
`;

const SHARED_STYLES = `
  :root {
    --bg: #f4f0e8;
    --ink: #1a1712;
    --ink-soft: rgba(26, 23, 18, 0.55);
    --ink-faint: rgba(26, 23, 18, 0.14);
    --ink-ghost: rgba(26, 23, 18, 0.07);
  }

  * { margin: 0; padding: 0; box-sizing: border-box; }

  html, body {
    background: var(--bg);
    color: var(--ink);
    font-family: 'Figtree', system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  /* Anchor jumps land below the fixed top nav instead of underneath it. */
  html { scroll-padding-top: 88px; }

  a { color: inherit; text-decoration: none; }

  .corner {
    position: fixed;
    z-index: 3;
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 500;
  }
  .corner.tl { top: 24px; left: 28px; display: flex; align-items: center; gap: 8px; }
  .corner.tr { top: 24px; right: 28px; display: flex; align-items: center; gap: 18px; }

  .corner.tr .nav-links {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .corner a { color: inherit; text-decoration: none; transition: color 0.2s ease; }
  .corner a:hover { color: var(--ink); }

  .nav-dot {
    width: 3px; height: 3px; border-radius: 50%;
    background: var(--ink-faint); display: inline-block;
  }

  #pound-home {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.035em;
    color: var(--ink);
    text-transform: none;
    display: inline-block;
  }

  .menu-btn {
    display: none;
    width: 38px;
    height: 38px;
    align-items: center;
    justify-content: center;
    background: var(--bg);
    border: 1px solid var(--ink-faint);
    border-radius: 8px;
    cursor: pointer;
    color: var(--ink);
    padding: 0;
    transition: border-color 0.15s ease, background 0.15s ease;
  }
  .menu-btn:hover { border-color: var(--ink-soft); }
  .menu-btn[aria-expanded="true"] {
    border-color: var(--ink-soft);
    background: var(--ink-ghost);
  }

  .menu-panel {
    display: none;
    position: fixed;
    top: 70px;
    right: 16px;
    z-index: 4;
    background: var(--bg);
    border: 1px solid var(--ink-faint);
    border-radius: 10px;
    padding: 8px;
    min-width: 200px;
    box-shadow: 0 8px 24px rgba(26, 23, 18, 0.08);
    flex-direction: column;
    gap: 2px;
    animation: menu-fade 0.15s ease both;
  }
  .menu-panel.open { display: flex; }
  .menu-panel a {
    font-size: 13px;
    color: var(--ink);
    text-decoration: none;
    padding: 10px 14px;
    border-radius: 6px;
    text-transform: none;
    letter-spacing: normal;
    font-weight: 500;
    transition: background 0.15s ease;
  }
  .menu-panel a:hover { background: var(--ink-ghost); }
  .menu-panel-section {
    font-size: 10px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 600;
    padding: 10px 14px 6px;
  }
  .menu-panel-divider {
    height: 1px;
    background: var(--ink-ghost);
    margin: 4px 8px;
  }
  .menu-panel a.active { color: var(--ink); background: var(--ink-ghost); }

  @media (max-width: 720px) {
    .corner.tr { top: 16px; right: 16px; gap: 0; }
    .corner.tr .nav-links { display: none; }
    .menu-btn { display: inline-flex; }
    .corner.tl { top: 16px; left: 16px; }
  }

  @keyframes el-fade-in {
    from { opacity: 0; }
    to   { opacity: 1; }
  }
  @keyframes menu-fade {
    from { opacity: 0; transform: translateY(-4px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

function buildNav(activeSlug?: string): string {
  const docsLinks = Object.entries(PAGES)
    .map(
      ([slug, title]) =>
        `    <a href="/docs/${slug}"${activeSlug === slug ? ' class="active"' : ""}>${title}</a>`
    )
    .join("\n");

  return `
<div class="corner tl">
  <a href="/" id="pound-home">pound</a>
</div>
<div class="corner tr" style="animation: el-fade-in 0.2s ease both;">
  <div class="nav-links">
    <a href="/docs/what-is-pound">what is pound?</a>
    <span class="nav-dot"></span>
    <a href="/docs">docs</a>
  </div>
  <button class="menu-btn" id="menu-btn" type="button" aria-label="Menu" aria-expanded="false">
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
      <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>
    </svg>
  </button>
</div>

<div class="menu-panel" id="menu-panel" role="menu">
  <a href="/docs/what-is-pound">what is pound?</a>
  <div class="menu-panel-divider"></div>
  <div class="menu-panel-section">Docs</div>
${docsLinks}
</div>
`;
}

function docsLayout(activeSlug: string, bodyContent: string): string {
  const sidebarLinks = Object.entries(PAGES)
    .flatMap(([slug, title]) => {
      const link = `<a href="/docs/${slug}"${activeSlug === slug ? ' class="active"' : ""}>${title}</a>`;
      // Expand a page's in-page sections as indented sub-links once it's active.
      if (slug !== activeSlug || !SUBNAV[slug]) return [link];
      const subLinks = SUBNAV[slug]
        .map(
          ({ id, title: subTitle }) => `<a class="sub" href="/docs/${slug}#${id}">${subTitle}</a>`
        )
        .join("");
      // Group the sub-links so one continuous left border runs the whole height
      // (per-item borders break into segments because of the nav gap).
      return [link, `<div class="subnav">${subLinks}</div>`];
    })
    .join("\n    ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
${SHARED_HEAD}
<title>pound — docs</title>
<style>
${SHARED_STYLES}

  body {
    min-height: 100vh;
    zoom: 1.05;
  }

  .sidebar {
    position: fixed;
    top: 0;
    left: 0;
    width: 220px;
    height: 100vh;
    overflow-y: auto;
    padding: 80px 0 40px 28px;
    border-right: 1px solid var(--ink-faint);
  }

  .sidebar-label {
    font-size: 10px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 600;
    margin-bottom: 12px;
  }

  .sidebar nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sidebar nav a {
    font-size: 13px;
    color: var(--ink-soft);
    text-decoration: none;
    padding: 6px 12px 6px 0;
    border-radius: 6px;
    transition: color 0.15s ease;
    font-weight: 500;
  }

  .sidebar nav a:hover { color: var(--ink); }
  .sidebar nav a.active { color: var(--ink); }

  .sidebar nav .subnav {
    display: flex;
    flex-direction: column;
    margin-left: 8px;
    border-left: 1px solid var(--ink-faint);
  }

  .sidebar nav a.sub {
    font-size: 12px;
    padding: 4px 12px 4px 14px;
    font-weight: 400;
  }

  .content {
    padding: 80px 60px 80px 60px;
    max-width: 720px;
    margin: 0 auto;
  }

  .content h1 {
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.025em;
    margin-bottom: 20px;
  }

  .content h2 {
    font-size: 16px;
    font-weight: 600;
    margin-top: 36px;
    margin-bottom: 10px;
    letter-spacing: -0.01em;
  }

  .content h3 {
    font-size: 13px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-soft);
    margin-top: 28px;
    margin-bottom: 8px;
  }

  .content p {
    font-size: 14px;
    line-height: 1.75;
    color: rgba(26, 23, 18, 0.8);
    margin-bottom: 16px;
  }

  .content .code-block {
    position: relative;
    margin-bottom: 20px;
  }

  .content pre {
    background: var(--ink-ghost);
    border: 1px solid var(--ink-faint);
    border-radius: 8px;
    padding: 16px 18px;
    overflow-x: auto;
  }

  /* Leave room so the scrolling code never slides under the copy button. */
  .content .code-block pre {
    padding-right: 44px;
  }

  .content code {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 12px;
    color: var(--ink);
  }

  .content p code,
  .content li code {
    background: var(--ink-ghost);
    border: 1px solid var(--ink-faint);
    border-radius: 4px;
    padding: 1px 5px;
  }

  .content table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 20px;
    font-size: 13px;
  }

  .content th {
    text-align: left;
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 600;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ink-faint);
  }

  .content td {
    padding: 10px 12px;
    border-bottom: 1px solid var(--ink-ghost);
    line-height: 1.5;
    color: rgba(26, 23, 18, 0.8);
  }

  .content strong { font-weight: 600; color: var(--ink); }

  .content ul, .content ol {
    padding-left: 22px;
    margin-bottom: 16px;
  }

  .content li {
    font-size: 14px;
    line-height: 1.75;
    color: rgba(26, 23, 18, 0.8);
    margin-bottom: 4px;
  }

  .content ul:has(li > a) {
    padding-left: 0;
    list-style: none;
  }

  .content ul li:has(> a) {
    list-style: none;
    margin-bottom: 8px;
  }

  .content ul li:has(> a) > a {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
    padding: 11px 16px;
    border: 1px solid var(--ink-faint);
    border-radius: 8px;
    min-width: 200px;
    transition: border-color 0.15s ease, background 0.15s ease, gap 0.15s ease;
  }

  .content ul li:has(> a) > a::after {
    content: '→';
    font-weight: 400;
    color: var(--ink-soft);
    margin-left: auto;
    padding-left: 24px;
  }

  .content ul li:has(> a) > a:hover {
    border-color: rgba(26, 23, 18, 0.3);
    background: var(--ink-ghost);
    gap: 14px;
  }

  .content pre {
    position: relative;
    z-index: 2;
  }

  .copy-btn {
    position: absolute;
    top: 10px;
    right: 10px;
    background: none;
    border: none;
    padding: 2px;
    cursor: pointer;
    color: var(--ink-soft);
    transition: color 0.15s ease;
    line-height: 0;
  }

  .copy-btn:hover { color: var(--ink); }

  .hash-particle {
    position: fixed;
    pointer-events: none;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-weight: 500;
    color: var(--ink);
    z-index: 1;
    will-change: transform, opacity;
    animation: hash-smoke var(--dur) ease-out forwards;
  }

  @keyframes hash-smoke {
    0%   { transform: translate(0, 0) scale(0.7);                    opacity: 0; }
    8%   { opacity: var(--peak-opacity); }
    100% { transform: translate(var(--dx), var(--dy)) scale(1.1);    opacity: 0; }
  }

  .sidebar { animation: el-fade-in 0.2s ease both; }
  .content { animation: el-fade-in 0.2s ease 0.05s both; }

  @media (max-width: 640px) {
    body { grid-template-columns: 1fr; }
    .sidebar { display: none; }
    .content { padding: 80px 24px 60px; }
  }
</style>
</head>
<body>
${buildNav(activeSlug)}
<div class="sidebar">
  <div class="sidebar-label">Docs</div>
  <nav>
    ${sidebarLinks}
  </nav>
</div>
<div class="content">
  ${bodyContent}
</div>
<script>
  function spawnHash(originRect) {
    const count = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'hash-particle';
      el.textContent = '#';
      const size = 9 + Math.random() * 5;
      el.style.fontSize = size + 'px';
      const spawnX = originRect.left + 6 + Math.random() * Math.max(0, originRect.width - 12);
      const spawnY = originRect.top + originRect.height / 2;
      const drift = (Math.random() - 0.5) * 12;
      const rise = 140 + Math.random() * 100;
      const dur = 1600 + Math.random() * 800;
      const delay = i * 80 + Math.random() * 60;
      const peakOpacity = 0.25 + Math.random() * 0.35;
      el.style.setProperty('--dx', drift + 'px');
      el.style.setProperty('--dy', -rise + 'px');
      el.style.setProperty('--dur', dur + 'ms');
      el.style.setProperty('--peak-opacity', peakOpacity);
      el.style.animationDelay = delay + 'ms';
      el.style.left = (spawnX - size * 0.35) + 'px';
      el.style.top = (spawnY - size * 0.5) + 'px';
      document.body.appendChild(el);
      el.addEventListener('animationend', () => el.remove());
    }
  }

  const copyIcon = '<svg width="14" height="14" viewBox="0 0 15 15" fill="none" aria-hidden="true"><rect x="4.5" y="4.5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.25"/><path d="M10.5 4.5V2.5A1.5 1.5 0 0 0 9 1H2.5A1.5 1.5 0 0 0 1 2.5V9a1.5 1.5 0 0 0 1.5 1.5h2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>';
  const checkIcon = '<svg width="14" height="14" viewBox="0 0 15 15" fill="none" aria-hidden="true"><path d="M2.5 8L6 11.5L12.5 4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  document.querySelectorAll('.content pre').forEach(pre => {
    // Wrap the <pre> so the copy button anchors to the visible box instead of
    // the scrollable content — otherwise it drifts when the code scrolls sideways.
    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);

    const btn = document.createElement('button');
    btn.className = 'copy-btn';
    btn.setAttribute('aria-label', 'Copy');
    btn.innerHTML = copyIcon;
    btn.addEventListener('click', async () => {
      const rect = btn.getBoundingClientRect();
      const shield = btn.cloneNode(true);
      shield.style.position = 'fixed';
      shield.style.zIndex = '2';
      shield.style.pointerEvents = 'none';
      shield.style.margin = '0';
      shield.style.left = rect.left + 'px';
      shield.style.top = rect.top + 'px';
      shield.style.width = rect.width + 'px';
      shield.style.height = rect.height + 'px';
      shield.style.boxSizing = 'border-box';
      shield.style.background = 'color-mix(in srgb, var(--bg) 93%, var(--ink))';
      document.body.appendChild(shield);
      spawnHash(rect);
      const code = pre.querySelector('code');
      try {
        await navigator.clipboard.writeText(code ? code.textContent : pre.textContent);
        shield.innerHTML = checkIcon;
        setTimeout(() => { shield.innerHTML = copyIcon; }, 1500);
      } catch (e) {}
      setTimeout(() => shield.remove(), 2500);
    });
    wrapper.appendChild(btn);
  });

  const menuBtn = document.getElementById('menu-btn');
  const menuPanel = document.getElementById('menu-panel');
  function closeMenu() {
    menuPanel.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
  }
  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = menuPanel.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });
  document.addEventListener('click', (e) => {
    if (!menuPanel.contains(e.target) && !menuBtn.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
</script>
</body>
</html>`;
}

export async function docsPage(slug?: string): Promise<Response> {
  const resolvedSlug = slug && PAGES[slug] ? slug : "quick-start";
  const filePath = path.join(DOCS_DIR, `${resolvedSlug}.md`);

  let markdown: string;
  try {
    markdown = await readFile(filePath, "utf-8");
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const html = docsLayout(resolvedSlug, await marked(markdown));
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
