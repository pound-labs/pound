export function homepage(): Response {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>pound</title>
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
    height: 100%;
    background: var(--bg);
    color: var(--ink);
    font-family: 'Figtree', system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    overflow: hidden;
  }

  body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .field { display: none; }

  .field .row {
    white-space: nowrap;
    font-size: 12px;
    line-height: 28px;
    color: var(--ink-ghost);
    letter-spacing: 0.01em;
    user-select: none;
    transition: color 0.8s ease;
  }

  .field .row span { margin-right: 18px; }

  body.hover-mark .field .row {
    color: var(--ink-faint);
  }

  main {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 28px;
  }

  .mark {
    font-size: 44px;
    font-weight: 700;
    letter-spacing: -0.04em;
    color: var(--ink);
    cursor: default;
    transition: letter-spacing 0.4s ease;
  }

  .mark:hover {
    letter-spacing: -0.02em;
  }


  .install {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px 8px 14px;
    background: var(--bg);
    border: 1px solid var(--ink-faint);
    border-radius: 999px;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 12px;
    color: var(--ink);
    cursor: pointer;
    user-select: none;
    transition: border-color 0.2s ease, background 0.2s ease;
  }

  .install:hover {
    border-color: var(--ink);
    background: color-mix(in srgb, var(--bg) 96%, var(--ink));
  }

  .install .dollar {
    color: var(--ink-soft);
  }

  .install .copy-ic {
    width: 12px;
    height: 12px;
    color: var(--ink-soft);
    transition: color 0.2s ease;
  }

  .install:hover .copy-ic { color: var(--ink); }

  .install .copied-text { display: none; }

  /* top-left wordmark dot + bottom-right meta */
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
  .corner.br { bottom: 28px; right: 28px; }

  .corner.tr .nav-links {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .corner a {
    color: inherit;
    text-decoration: none;
    transition: color 0.2s ease;
  }
  .corner a:hover { color: var(--ink); }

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

  @keyframes menu-fade {
    from { opacity: 0; transform: translateY(-4px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .nav-dot {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: var(--ink-faint);
    display: inline-block;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ink);
    display: inline-block;
  }

  .tab-switch {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    background: var(--ink-ghost);
    border-radius: 999px;
    padding: 3px;
  }

  .tab-switch button {
    background: none;
    border: none;
    padding: 3px 10px;
    font-family: 'Figtree', system-ui, sans-serif;
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-soft);
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
    line-height: 1;
  }

  .tab-switch button.active {
    background: var(--bg);
    color: var(--ink);
    box-shadow: 0 1px 3px rgba(0,0,0,0.08);
  }

  @media (max-width: 720px) {
    .corner.tl { display: none; }
    .corner.tr { top: 16px; right: 16px; gap: 0; }
    .corner.tr .nav-links { display: none; }
    .menu-btn { display: inline-flex; }
    .corner.br { display: none; }
    .mark { font-size: 38px; }
  }

  .hash-particle {
    position: fixed;
    pointer-events: none;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-weight: 500;
    color: var(--ink);
    z-index: 2;
    will-change: transform, opacity;
    z-index: 1;
    animation: hash-smoke var(--dur) ease-out forwards;
  }

  @keyframes hash-smoke {
    0%   { transform: translate(0, 0) scale(0.7);             opacity: 0;   }
    8%   { opacity: var(--peak-opacity); }
    100% { transform: translate(var(--dx), var(--dy)) scale(1.1); opacity: 0; }
  }

</style>
</head>
<body>

<div class="corner tl">
  <span class="dot"></span>
  <div class="tab-switch">
    <button class="active">human</button>
    <button onclick="location.href='/AGENTS.md'">agents</button>
  </div>
</div>

<div class="corner tr">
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

<main id="main">
  <div class="mark">pound</div>
  <button class="install" id="install" type="button" aria-label="Copy install command">
    <span class="dollar">$</span>
    <span class="label-text">npm i pound-cli</span>
    <span class="copied-text">copied</span>
    <svg class="copy-ic" viewBox="0 0 15 15" fill="none" aria-hidden="true">
      <rect x="4.5" y="4.5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.25"/>
      <path d="M10.5 4.5V2.5A1.5 1.5 0 0 0 9 1H2.5A1.5 1.5 0 0 0 1 2.5V9a1.5 1.5 0 0 0 1.5 1.5h2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    </svg>
  </button>
</main>

<script>
  const install = document.getElementById('install');

  function spawnHash(originRect) {
    const count = 6 + Math.floor(Math.random() * 3);
    const cx = originRect.left + originRect.width / 2;
    const cy = originRect.top + originRect.height / 2;

    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'hash-particle';
      el.textContent = '#';

      const size = 10 + Math.random() * 10;
      el.style.fontSize = size + 'px';

      const spawnX = originRect.left + 6 + Math.random() * Math.max(0, originRect.width - 12);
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
      el.style.top = (cy - size * 0.5) + 'px';

      document.body.appendChild(el);
      el.addEventListener('animationend', () => el.remove());
    }
  }

  const copyIcon = '<rect x="4.5" y="4.5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.25"/><path d="M10.5 4.5V2.5A1.5 1.5 0 0 0 9 1H2.5A1.5 1.5 0 0 0 1 2.5V9a1.5 1.5 0 0 0 1.5 1.5h2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>';
  const checkIcon = '<path d="M2.5 8L5.5 11.5L12.5 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';

  install.addEventListener('click', async () => {
    spawnHash(install.getBoundingClientRect());
    try {
      await navigator.clipboard.writeText('npm i pound-cli');
    } catch (e) {}
    const ic = install.querySelector('.copy-ic');
    ic.innerHTML = checkIcon;
    setTimeout(() => { ic.innerHTML = copyIcon; }, 1500);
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
</html>
`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
