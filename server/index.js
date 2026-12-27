import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { fileURLToPath } from 'node:url'; import { performance } from 'node:perf_hooks';
import { WebSocketServer } from 'ws'; import { Game } from './game.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const MOUNTS = [['/shared/', path.join(ROOT, 'shared')], ['/three/', path.join(ROOT, 'node_modules', 'three')], ['/', path.join(ROOT, 'public')]];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };

// Адреса для друзей: сначала настоящая сеть, виртуальные адаптеры (WSL, VMware, VPN) отбрасываем
export function lanUrls() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list) {
    if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
    out.push({ name, url: `http://${a.address}:${PORT}`, virtual: /vethernet|vmware|virtualbox|wsl|hyper-v|docker|tailscale|zerotier|vpn|tun|tap/i.test(name) });
  }
  const real = out.filter(o => !o.virtual);
  return (real.length ? real : out).map(o => o.url);
}

const server = http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/') p = '/index.html';
  const [pre, dir] = MOUNTS.find(([m]) => p.startsWith(m));
  const file = path.normalize(path.join(dir, p.slice(pre.length)));
  if (!file.startsWith(dir + path.sep) || !MIME[path.extname(file)]) { res.writeHead(404).end('404'); return; }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404).end('404'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)], 'Cache-Control': pre === '/three/' ? 'max-age=86400' : 'no-cache' }).end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 4096 }), socks = new Map();
const put = (ws, s, skip) => { if (ws.readyState === 1 && !(skip && ws.bufferedAmount > 65536)) ws.send(s); };
const game = new Game(
  (id, m) => { const ws = socks.get(id); if (ws) put(ws, JSON.stringify(m)); },
  (m, skip) => { const s = JSON.stringify(m); for (const ws of socks.values()) put(ws, s, skip); });

wss.on('connection', ws => {
  let id = 0; ws.alive = true;
  ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (id) return game.message(id, m);
    if (m.t !== 'join') return;
    id = game.join(m);
    if (!id) { put(ws, JSON.stringify({ t: 'full' })); ws.close(); return; }
    socks.set(id, ws);
    put(ws, JSON.stringify({ t: 'welcome', id, urls: lanUrls() }));
    game.lobby();
    if (game.state === 'race' || game.state === 'count') put(ws, JSON.stringify({ t: 'race', spectate: true, ...game.raceInfo() }));
  });
  ws.on('close', () => { if (id) { socks.delete(id); game.leave(id); } });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 8000);
let last = performance.now();
setInterval(() => { const n = performance.now(); game.update((n - last) / 1000); last = n; }, 8);

const fail = e => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Порт ${PORT} занят. Возможно, игра уже запущена: откройте http://localhost:${PORT}\n  Или задайте другой порт переменной PORT.\n`);
  else console.error(e); process.exit(1);
};
server.on('error', fail); wss.on('error', fail);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  РАЗРЯД запущен\n\n  Вы:      http://localhost:${PORT}`);
  lanUrls().forEach(u => console.log(`  Друзья:  ${u}`));
  console.log('\n  Не закрывайте это окно, пока играете. Выход: Ctrl+C\n');
});
