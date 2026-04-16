export function homepage(): Response {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pound — AI Skill Marketplace</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  background: #06060f;
  color: white;
  font-family: 'Figtree', system-ui, sans-serif;
  height: 100vh;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

canvas {
  position: fixed;
  inset: 0;
  z-index: 0;
}

.vignette {
  position: fixed;
  inset: 0;
  z-index: 1;
  background: radial-gradient(ellipse 55% 60% at 50% 50%, transparent 0%, #06060f 100%);
  pointer-events: none;
}

main {
  position: relative;
  z-index: 2;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  gap: 20px;
}

h1 {
  font-size: clamp(48px, 8vw, 88px);
  font-weight: 600;
  letter-spacing: -0.05em;
  line-height: 1;
  color: #fff;
}

.tagline {
  font-size: 16px;
  color: rgba(255,255,255,0.65);
  letter-spacing: 0.03em;
  font-weight: 400;
  text-transform: uppercase;
}

.install-wrap {
  position: relative;
  margin-top: 8px;
}

.install-box {
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(255,255,255,0.1);
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 10px;
  padding: 11px 18px;
  cursor: pointer;
  transition: border-color 0.18s, background 0.18s;
  user-select: none;
}

.install-box:hover {
  border-color: rgba(255,255,255,0.35);
  background: rgba(255,255,255,0.15);
}

.copy-icon {
  color: rgba(255,255,255,0.55);
  transition: color 0.18s;
  display: flex;
  flex-shrink: 0;
}

.install-box:hover .copy-icon {
  color: rgba(255,255,255,0.9);
}

.install-text {
  font-family: 'Menlo', 'Monaco', 'Consolas', monospace;
  font-size: 13px;
  color: rgba(255,255,255,0.9);
  letter-spacing: 0.02em;
}

.copied-msg {
  position: absolute;
  bottom: -22px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 11px;
  color: #7ef0c0;
  opacity: 0;
  transition: opacity 0.15s;
  white-space: nowrap;
  pointer-events: none;
}

.copied-msg.show {
  opacity: 1;
}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="vignette"></div>
<main>
  <h1>pound</h1>
  <p class="tagline">The marketplace for AI agent skills</p>
  <div class="install-wrap">
    <div class="install-box" onclick="copyInstall()">
      <span class="copy-icon">
        <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
          <rect x="4.5" y="4.5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.25"/>
          <path d="M10.5 4.5V2.5C10.5 1.67 9.83 1 9 1H2C1.17 1 1 1.67 1 2.5V9.5C1 10.33 1.67 11 2 11H4.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
        </svg>
      </span>
      <span class="install-text">npm i pound-cli</span>
    </div>
    <span class="copied-msg" id="copied">copied to clipboard</span>
  </div>
</main>
<script type="module">
import { prepareWithSegments, measureNaturalWidth } from 'https://esm.sh/@chenglou/pretext@0.0.5';

const SKILLS = [
  'summarize','translate','search','analyze','code','plan','scrape','fetch',
  'classify','embed','chunk','route','schedule','cache','stream','parse',
  'format','validate','extract','generate','compare','rank','filter',
  'transform','aggregate','monitor','notify','deploy','test','debug',
  'optimize','document','review','ingest','index','query','synthesize',
  'compress','expand','convert','detect','predict','label','cluster',
  'annotate','evaluate','benchmark','simulate','infer','reason','explain',
  'rewrite','critique','transcribe','segment','tokenize','normalize',
  'deduplicate','merge','split','pipeline','workflow','agent','skill',
  'prompt','context','memory','retrieval','vision','audio','speech',
];

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const FONT_SIZE = 12;
const FONT = FONT_SIZE + 'px Figtree';
const LINE_H = 28;
const GAP = 18;
const REPEL_RADIUS = 110;
const REPEL_FORCE = 5;

const mouse = { x: -9999, y: -9999 };
let words = [];
let measured = null;

async function init() {
  await document.fonts.ready;
  measured = SKILLS.map(text => {
    const prep = prepareWithSegments(text, FONT);
    return { text, width: Math.ceil(measureNaturalWidth(prep)) };
  });
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  window.addEventListener('mouseleave', () => { mouse.x = -9999; mouse.y = -9999; });
  requestAnimationFrame(tick);
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  buildLayout();
}

function buildLayout() {
  if (!measured) return;
  words = [];
  const pool = [...measured];
  let x = GAP, y = LINE_H;
  let idx = 0;
  while (y < canvas.height + LINE_H * 2) {
    const w = pool[idx % pool.length];
    idx++;
    if (x + w.width + GAP > canvas.width) {
      x = GAP;
      y += LINE_H;
      continue;
    }
    words.push({
      text: w.text,
      width: w.width,
      x, y,
      ox: x, oy: y,
      vx: 0, vy: 0,
      alpha: 0.1 + Math.random() * 0.11,
    });
    x += w.width + GAP;
  }
}

function tick() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = FONT;

  for (const w of words) {
    const dx = w.x - mouse.x;
    const dy = w.y - mouse.y;
    const dist2 = dx * dx + dy * dy;

    if (dist2 < REPEL_RADIUS * REPEL_RADIUS) {
      const dist = Math.sqrt(dist2) || 1;
      const strength = (1 - dist / REPEL_RADIUS) * REPEL_FORCE;
      w.vx += (dx / dist) * strength;
      w.vy += (dy / dist) * strength;
    }

    w.vx = (w.vx + (w.ox - w.x) * 0.04) * 0.80;
    w.vy = (w.vy + (w.oy - w.y) * 0.04) * 0.80;
    w.x += w.vx;
    w.y += w.vy;

    ctx.globalAlpha = w.alpha;
    ctx.fillStyle = 'white';
    ctx.fillText(w.text, w.x, w.y);
  }

  ctx.globalAlpha = 1;
  requestAnimationFrame(tick);
}

window.copyInstall = function() {
  navigator.clipboard.writeText('npm i pound-cli').catch(() => {});
  const el = document.getElementById('copied');
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1800);
};

init();
</script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
