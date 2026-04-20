export function skillsPage(): Response {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>pound — skills</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  :root {
    --bg: #f4f0e8;
    --ink: #1a1712;
    --ink-soft: rgba(26, 23, 18, 0.55);
    --ink-faint: rgba(26, 23, 18, 0.14);
    --ink-ghost: rgba(26, 23, 18, 0.07);
  }

  * { margin: 0; padding: 0; box-sizing: border-box; }

  html, body {
    min-height: 100%;
    background: var(--bg);
    color: var(--ink);
    font-family: 'Figtree', system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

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

  .corner a { color: inherit; text-decoration: none; transition: color 0.2s ease; }
  .corner a:hover { color: var(--ink); }

  .nav-dot { width: 3px; height: 3px; border-radius: 50%; background: var(--ink-faint); display: inline-block; }

  #pound-home {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.035em;
    color: var(--ink);
    text-transform: none;
    display: inline-block;
  }

  @keyframes el-fade-in {
    from { opacity: 0; }
    to   { opacity: 1; }
  }

  .page { animation: el-fade-in 0.2s ease both; }

  .page {
    max-width: 860px;
    margin: 0 auto;
    padding: 96px 28px 80px;
  }

  .page-header {
    margin-bottom: 48px;
  }

  .page-title {
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.025em;
    margin-bottom: 8px;
  }

  .page-subtitle {
    font-size: 13px;
    color: var(--ink-soft);
    letter-spacing: 0.02em;
  }

  .skills-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 12px;
  }

  .skill-card {
    background: var(--bg);
    border: 1px solid var(--ink-faint);
    border-radius: 10px;
    padding: 18px 20px;
    cursor: default;
    transition: border-color 0.2s ease, background 0.2s ease;
  }

  .skill-card:hover {
    border-color: rgba(26, 23, 18, 0.3);
    background: color-mix(in srgb, var(--bg) 97%, var(--ink));
  }

  .skill-name {
    font-size: 14px;
    font-weight: 600;
    letter-spacing: -0.01em;
    margin-bottom: 6px;
  }

  .skill-slug {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 11px;
    color: var(--ink-soft);
    margin-bottom: 10px;
  }

  .skill-desc {
    font-size: 12px;
    color: var(--ink-soft);
    line-height: 1.6;
  }

  .skill-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--ink-ghost);
  }

  .skill-count {
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 500;
  }

  .skill-copy {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 10px;
    color: var(--ink-soft);
    background: var(--ink-ghost);
    border: 1px solid var(--ink-faint);
    border-radius: 4px;
    padding: 3px 7px;
    cursor: pointer;
    transition: border-color 0.15s ease, color 0.15s ease;
  }

  .skill-copy:hover { border-color: var(--ink-soft); color: var(--ink); }

  .loading {
    padding: 48px 0;
  }

  .hash-loader {
    display: flex;
    align-items: flex-end;
    gap: 5px;
  }

  .hash-loader span {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-weight: 500;
    font-size: 22px;
    color: var(--ink);
    opacity: 0.1;
    display: inline-block;
    animation: hash-wave 1.5s ease-in-out infinite;
  }

  .hash-loader span:nth-child(2) { animation-delay: 0.18s; }
  .hash-loader span:nth-child(3) { animation-delay: 0.36s; }
  .hash-loader span:nth-child(4) { animation-delay: 0.54s; }
  .hash-loader span:nth-child(5) { animation-delay: 0.72s; }

  @keyframes hash-wave {
    0%, 100% { opacity: 0.1; transform: translateY(0); }
    40%       { opacity: 0.6; transform: translateY(-7px); }
    60%       { opacity: 0.4; transform: translateY(-4px); }
  }

  .empty {
    font-size: 13px;
    color: var(--ink-soft);
    padding: 40px 0;
  }

  @media (max-width: 560px) {
    .page { padding-top: 80px; }
    .skills-grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>

<div class="corner tl">
  <a href="/" id="pound-home">pound</a>
</div>

<div class="corner tr" style="animation: el-fade-in 0.2s ease both;">
  <a href="/docs">docs</a>
  <span class="nav-dot"></span>
  <a href="/skills">skills</a>
  <span class="nav-dot"></span>
  <a href="https://github.com/Ooootto/pound" target="_blank" rel="noopener noreferrer">github</a>
</div>

<div class="page">
  <div class="page-header">
    <div class="page-title">Popular Skills</div>
    <div class="page-subtitle">The most-used public skills in the marketplace</div>
  </div>
  <div class="skills-grid" id="grid">
    <div class="loading">
      <div class="hash-loader">
        <span>#</span><span>#</span><span>#</span><span>#</span><span>#</span>
      </div>
    </div>
  </div>
</div>

<script>
  async function load() {
    const grid = document.getElementById('grid');
    try {
      const res = await fetch('/internal/skills/popular');
      const data = await res.json();
      const list = data.skills || [];
      if (list.length === 0) {
        grid.innerHTML = '<div class="empty">No public skills yet.</div>';
        return;
      }
      grid.innerHTML = list.map(s => \`
        <div class="skill-card">
          <div class="skill-name">\${esc(s.name || s.slug)}</div>
          <div class="skill-slug">#\${esc(s.slug)}</div>
          \${s.description ? \`<div class="skill-desc">\${esc(s.description)}</div>\` : ''}
          <div class="skill-footer">
            <span class="skill-count">\${s.fetchCount} uses</span>
            <button class="skill-copy" onclick="copy(this, '#get \${esc(s.slug)}')">#get \${esc(s.slug.split('/')[1] || s.slug)}</button>
          </div>
        </div>
      \`).join('');
    } catch (e) {
      grid.innerHTML = '<div class="empty">Failed to load skills.</div>';
    }
  }

  function esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function copy(btn, text) {
    navigator.clipboard.writeText(text).catch(() => {});
    const orig = btn.textContent;
    btn.textContent = 'copied';
    setTimeout(() => btn.textContent = orig, 1200);
  }

  load();

</script>

</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
