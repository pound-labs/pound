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

  .corner.tr .nav-links {
    display: flex;
    align-items: center;
    gap: 18px;
  }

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

  @keyframes el-fade-in {
    from { opacity: 0; }
    to   { opacity: 1; }
  }
  @keyframes menu-fade {
    from { opacity: 0; transform: translateY(-4px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .page { animation: el-fade-in 0.2s ease both; }

  .page {
    max-width: 860px;
    margin: 0 auto;
    padding: 96px 28px 80px;
  }

  .page-header {
    margin-bottom: 32px;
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

  .search-wrap {
    margin-bottom: 28px;
    position: relative;
  }

  .search-input {
    width: 100%;
    height: 42px;
    background: var(--bg);
    border: 1px solid var(--ink-faint);
    border-radius: 8px;
    padding: 0 14px 0 38px;
    font-family: 'Figtree', system-ui, sans-serif;
    font-size: 13px;
    color: var(--ink);
    outline: none;
    transition: border-color 0.15s ease;
    appearance: none;
  }

  .search-input::placeholder { color: var(--ink-soft); }
  .search-input:focus { border-color: rgba(26, 23, 18, 0.35); }

  .search-icon {
    position: absolute;
    left: 13px;
    top: 50%;
    transform: translateY(-50%);
    width: 14px;
    height: 14px;
    color: var(--ink-soft);
    pointer-events: none;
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
    cursor: pointer;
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

  /* Modal */
  .modal-backdrop {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 10;
    background: rgba(26, 23, 18, 0.45);
    backdrop-filter: blur(2px);
    animation: el-fade-in 0.15s ease both;
  }

  .modal-backdrop.open { display: flex; align-items: flex-start; justify-content: center; padding: 60px 20px 40px; overflow-y: auto; }

  .modal {
    background: var(--bg);
    border: 1px solid var(--ink-faint);
    border-radius: 14px;
    width: 100%;
    max-width: 680px;
    padding: 32px;
    position: relative;
    animation: modal-in 0.18s ease both;
  }

  @keyframes modal-in {
    from { opacity: 0; transform: translateY(10px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .modal-close {
    position: absolute;
    top: 18px;
    right: 18px;
    width: 28px;
    height: 28px;
    border: 1px solid var(--ink-faint);
    border-radius: 6px;
    background: transparent;
    cursor: pointer;
    color: var(--ink-soft);
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: border-color 0.15s ease, color 0.15s ease;
  }

  .modal-close:hover { border-color: var(--ink-soft); color: var(--ink); }

  .modal-name {
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.02em;
    margin-bottom: 8px;
    padding-right: 40px;
  }

  .modal-desc {
    font-size: 13px;
    color: var(--ink-soft);
    line-height: 1.6;
    margin-bottom: 18px;
  }

  .modal-meta {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 24px;
    padding-bottom: 20px;
    border-bottom: 1px solid var(--ink-faint);
    flex-wrap: wrap;
  }

  .modal-uses {
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 500;
  }

  .modal-author {
    font-size: 12px;
    color: var(--ink-soft);
    margin-top: 6px;
    margin-bottom: 14px;
  }

  .modal-author a {
    color: var(--ink);
    text-decoration: none;
    font-weight: 500;
    border-bottom: 1px solid var(--ink-faint);
    transition: border-color 0.15s ease;
  }

  .modal-author a:hover { border-color: var(--ink); }

  .modal-copy-btn {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 11px;
    color: var(--ink-soft);
    background: var(--ink-ghost);
    border: 1px solid var(--ink-faint);
    border-radius: 5px;
    padding: 4px 9px;
    cursor: pointer;
    transition: border-color 0.15s ease, color 0.15s ease;
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .modal-copy-btn:hover { border-color: var(--ink-soft); color: var(--ink); }

  .modal-copy-btn .copy-ic {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
    color: var(--ink-soft);
    transition: color 0.15s ease;
  }

  .modal-copy-btn:hover .copy-ic { color: var(--ink); }

  .modal-content-label {
    font-size: 10px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-soft);
    font-weight: 500;
    margin-bottom: 10px;
  }

  .modal-content-box {
    background: color-mix(in srgb, var(--bg) 90%, var(--ink));
    border: 1px solid var(--ink-faint);
    border-radius: 8px;
    padding: 18px 20px;
    overflow-x: auto;
    max-height: 440px;
    overflow-y: auto;
  }

  .modal-content-box pre {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 11.5px;
    line-height: 1.7;
    color: var(--ink);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .modal-loading {
    padding: 40px 0;
    display: flex;
    justify-content: center;
  }

  .hash-particle {
    position: fixed;
    pointer-events: none;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-weight: 500;
    color: var(--ink);
    z-index: 50;
    will-change: transform, opacity;
    animation: hash-smoke var(--dur) ease-out forwards;
  }

  @keyframes hash-smoke {
    0%   { transform: translate(0, 0) scale(0.7);                    opacity: 0; }
    8%   { opacity: var(--peak-opacity); }
    100% { transform: translate(var(--dx), var(--dy)) scale(1.1);    opacity: 0; }
  }

  @media (max-width: 720px) {
    .corner.tl { top: 16px; left: 16px; }
    .corner.tr { top: 16px; right: 16px; gap: 0; }
    .corner.tr .nav-links { display: none; }
    .menu-btn { display: inline-flex; }
  }

  @media (max-width: 560px) {
    .page { padding: 80px 18px 60px; }
    .skills-grid { grid-template-columns: 1fr; }
    .modal-backdrop.open { padding: 40px 12px 24px; }
    .modal { padding: 24px 18px; }
    .page-title { font-size: 24px; }
  }
</style>
</head>
<body>

<div class="corner tl">
  <a href="/" id="pound-home">pound</a>
</div>

<div class="corner tr" style="animation: el-fade-in 0.2s ease both;">
  <div class="nav-links">
    <a href="/docs/what-is-pound">what is pound?</a>
    <span class="nav-dot"></span>
    <a href="/docs">docs</a>
    <span class="nav-dot"></span>
    <a href="/skills">skills</a>
    <span class="nav-dot"></span>
    <a href="https://github.com/Ooootto/pound" target="_blank" rel="noopener noreferrer">github</a>
  </div>
  <button class="menu-btn" id="menu-btn" type="button" aria-label="Menu" aria-expanded="false">
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
      <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>
    </svg>
  </button>
</div>

<div class="menu-panel" id="menu-panel" role="menu">
  <a href="/docs/what-is-pound">what is pound?</a>
  <a href="/docs">docs</a>
  <a href="/skills">skills</a>
  <a href="https://github.com/Ooootto/pound" target="_blank" rel="noopener noreferrer">github</a>
</div>

<div class="page">
  <div class="page-header">
    <div class="page-title">Skills</div>
    <div class="page-subtitle">Browse and discover public skills in the marketplace</div>
  </div>

  <div class="search-wrap">
    <svg class="search-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
      <circle cx="6.5" cy="6.5" r="4.5"/>
      <path d="M10.5 10.5L14 14" stroke-linecap="round"/>
    </svg>
    <input class="search-input" id="search" type="text" placeholder="Search skills…" autocomplete="off" spellcheck="false">
  </div>

  <div class="skills-grid" id="grid">
    <div class="loading">
      <div class="hash-loader">
        <span>#</span><span>#</span><span>#</span><span>#</span><span>#</span>
      </div>
    </div>
  </div>
</div>

<!-- Detail modal -->
<div class="modal-backdrop" id="modal-backdrop">
  <div class="modal" id="modal">
    <button class="modal-close" id="modal-close" aria-label="Close">✕</button>
    <div id="modal-body"></div>
  </div>
</div>

<script>
  let currentQuery = '';
  let debounceTimer = null;

  function esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function renderCards(list) {
    const grid = document.getElementById('grid');
    if (list.length === 0) {
      grid.innerHTML = '<div class="empty">No skills found.</div>';
      return;
    }
    grid.innerHTML = list.map(s => \`
      <div class="skill-card" onclick="openSkill('\${esc(s.username)}', '\${esc(s.slug.split('/')[1] || s.slug)}', '\${esc(s.slug)}')">
        <div class="skill-name">\${esc(s.name || s.slug)}</div>
        <div class="skill-slug">#\${esc(s.slug)}</div>
        \${s.description ? \`<div class="skill-desc">\${esc(s.description)}</div>\` : ''}
        <div class="skill-footer">
          <span class="skill-count">\${s.fetchCount} uses</span>
          <button class="skill-copy" onclick="event.stopPropagation(); copy(this, '#\${esc(s.slug)}')">#\${esc(s.slug)}</button>
        </div>
      </div>
    \`).join('');
  }

  async function loadPopular() {
    const grid = document.getElementById('grid');
    grid.innerHTML = '<div class="loading"><div class="hash-loader"><span>#</span><span>#</span><span>#</span><span>#</span><span>#</span></div></div>';
    try {
      const res = await fetch('/internal/skills/popular');
      const data = await res.json();
      renderCards(data.skills || []);
    } catch (e) {
      grid.innerHTML = '<div class="empty">Failed to load skills.</div>';
    }
  }

  async function search(q) {
    const grid = document.getElementById('grid');
    grid.innerHTML = '<div class="loading"><div class="hash-loader"><span>#</span><span>#</span><span>#</span><span>#</span><span>#</span></div></div>';
    try {
      const res = await fetch('/internal/skills/search?q=' + encodeURIComponent(q));
      const data = await res.json();
      renderCards(data.skills || []);
    } catch (e) {
      grid.innerHTML = '<div class="empty">Search failed.</div>';
    }
  }

  async function openSkill(username, slug, fullSlug) {
    const backdrop = document.getElementById('modal-backdrop');
    const body = document.getElementById('modal-body');
    body.innerHTML = '<div class="modal-loading"><div class="hash-loader"><span>#</span><span>#</span><span>#</span><span>#</span><span>#</span></div></div>';
    backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';

    try {
      const res = await fetch(\`/internal/skills/detail?username=\${encodeURIComponent(username)}&slug=\${encodeURIComponent(slug)}\`);
      if (!res.ok) throw new Error('Not found');
      const s = await res.json();
      body.innerHTML = \`
        <div class="modal-name">\${esc(s.name || slug)}</div>
        <div class="modal-author">by <a href="https://github.com/\${esc(s.username)}" target="_blank" rel="noopener noreferrer">@\${esc(s.username)}</a></div>
        \${s.description ? \`<div class="modal-desc">\${esc(s.description)}</div>\` : ''}
        <div class="modal-meta">
          <span class="modal-uses">\${s.fetchCount} uses</span>
          <button class="modal-copy-btn" onclick="copy(this, '#\${esc(fullSlug)}')">#\${esc(fullSlug)}<svg class="copy-ic" viewBox="0 0 15 15" fill="none" aria-hidden="true"><rect x="4.5" y="4.5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.25"/><path d="M10.5 4.5V2.5A1.5 1.5 0 0 0 9 1H2.5A1.5 1.5 0 0 0 1 2.5V9a1.5 1.5 0 0 0 1.5 1.5h2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg></button>
        </div>
        <div class="modal-content-label">Skill file</div>
        <div class="modal-content-box"><pre>\${esc(s.content)}</pre></div>
      \`;
    } catch (e) {
      body.innerHTML = '<div class="empty">Failed to load skill details.</div>';
    }
  }

  function closeModal() {
    document.getElementById('modal-backdrop').classList.remove('open');
    document.body.style.overflow = '';
  }

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-backdrop')) closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  document.getElementById('search').addEventListener('input', (e) => {
    const q = e.target.value.trim();
    clearTimeout(debounceTimer);
    if (q === currentQuery) return;
    currentQuery = q;
    if (!q) {
      debounceTimer = setTimeout(loadPopular, 150);
    } else {
      debounceTimer = setTimeout(() => search(q), 300);
    }
  });

  function spawnHash(rect) {
    const count = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'hash-particle';
      el.textContent = '#';
      const size = 10 + Math.random() * 10;
      el.style.fontSize = size + 'px';
      const spawnX = rect.left + 6 + Math.random() * Math.max(0, rect.width - 12);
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
      el.style.top = (rect.top + rect.height / 2 - size * 0.5) + 'px';
      document.body.appendChild(el);
      el.addEventListener('animationend', () => el.remove());
    }
  }

  function copy(btn, text) {
    navigator.clipboard.writeText(text).catch(() => {});
    const rect = btn.getBoundingClientRect();
    const shield = btn.cloneNode(true);
    shield.style.position = 'fixed';
    shield.style.zIndex = '51';
    shield.style.pointerEvents = 'none';
    shield.style.margin = '0';
    shield.style.left = rect.left + 'px';
    shield.style.top = rect.top + 'px';
    shield.style.width = rect.width + 'px';
    shield.style.height = rect.height + 'px';
    shield.style.boxSizing = 'border-box';
    shield.style.background = 'var(--bg)';
    document.body.appendChild(shield);
    spawnHash(rect);
    const icon = shield.querySelector('.copy-ic');
    if (icon) {
      icon.innerHTML = '<path d="M2.5 8L5.5 11.5L12.5 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
      setTimeout(() => {
        icon.innerHTML = '<rect x="4.5" y="4.5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.25"/><path d="M10.5 4.5V2.5A1.5 1.5 0 0 0 9 1H2.5A1.5 1.5 0 0 0 1 2.5V9a1.5 1.5 0 0 0 1.5 1.5h2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>';
      }, 1500);
    }
    setTimeout(() => shield.remove(), 2500);
  }

  loadPopular();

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

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
