// Abre la web en este PC sin tocar la base de datos publicada: los informes se guardan solo en tu navegador.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { exec } from 'node:child_process';
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web'), PUERTO = 8080;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip' };
http.createServer((q, r) => {
  let f; try { f = path.join(WEB, decodeURIComponent(q.url.split('?')[0])); } catch { r.writeHead(400); return r.end(); }
  if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(WEB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f);
  if (path.basename(f) === 'config.js') b = b.toString().replace(/(supabaseUrl|supabaseAnonKey):\s*'[^']*'/g, "$1: ''");
  r.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b);
}).listen(PUERTO, '127.0.0.1', () => { console.log(`WargamesLogs de prueba: http://localhost:${PUERTO}\nDeja esta ventana abierta mientras lo miras; ciérrala para terminar.`); if (!process.argv.includes('--sin-abrir')) exec(`start "" http://localhost:${PUERTO}`); });
