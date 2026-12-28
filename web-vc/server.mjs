// ============================================================
// web-vc/server.mjs — Separate Discord-style VC Web Portal
// Linked to Prisma Postgres via ../.env (never exposed to browser)
// ============================================================

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.WEB_VC_PORT || 4800);
const DB_URL =
  process.env.VTUBE_DATABASE_URL_POOLED ||
  process.env.VTUBE_DATABASE_URL ||
  process.env.VTUBE_POSTGRES_URL ||
  '';

if (!DB_URL) {
  console.error('[web-vc] Missing VTUBE_DATABASE_URL_POOLED / VTUBE_DATABASE_URL in .env');
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: DB_URL,
  ssl: DB_URL.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
  max: 5,
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS vc_profiles (
      id TEXT PRIMARY KEY,
      name VARCHAR(32) NOT NULL,
      avatar TEXT NOT NULL DEFAULT '',
      tile_color VARCHAR(16) NOT NULL DEFAULT '#232833',
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS vc_rooms (
      id TEXT PRIMARY KEY,
      host_name VARCHAR(32) NOT NULL,
      tunnel_url TEXT NOT NULL DEFAULT '',
      is_active BOOLEAN NOT NULL DEFAULT FALSE,
      peer_count INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

function sendJson(res, code, data) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function readJson(req, limitBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeAvatar(v) {
  if (typeof v !== 'string') return '';
  if (v.length > 160 * 1024) return '';
  return /^data:image\/(png|jpeg|webp);base64,/.test(v) ? v : '';
}

function safeName(v) {
  return String(v || '').trim().slice(0, 24);
}

function safeColor(v) {
  return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : '#232833';
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    });
    return res.end();
  }

  try {
    if (url.pathname === '/api/health' && req.method === 'GET') {
      await pool.query('SELECT 1');
      return sendJson(res, 200, { ok: true, db: 'connected' });
    }

    if (url.pathname === '/api/profiles' && req.method === 'GET') {
      const { rows } = await pool.query(
        'SELECT id, name, avatar, tile_color AS "tileColor", last_seen_at AS "lastSeenAt" FROM vc_profiles ORDER BY last_seen_at DESC LIMIT 50'
      );
      return sendJson(res, 200, { profiles: rows });
    }

    if (url.pathname === '/api/profiles' && req.method === 'POST') {
      const body = await readJson(req);
      const id = String(body.id || '').trim().slice(0, 64);
      const name = safeName(body.name);
      if (!id || !name) return sendJson(res, 400, { error: 'id and name are required' });
      const avatar = safeAvatar(body.avatar);
      const tileColor = safeColor(body.tileColor);
      await pool.query(
        `INSERT INTO vc_profiles (id, name, avatar, tile_color, last_seen_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           avatar = CASE WHEN EXCLUDED.avatar <> '' THEN EXCLUDED.avatar ELSE vc_profiles.avatar END,
           tile_color = EXCLUDED.tile_color,
           last_seen_at = NOW()`,
        [id, name, avatar, tileColor]
      );
      return sendJson(res, 200, { ok: true });
    }

    if (url.pathname === '/api/rooms/active' && req.method === 'GET') {
      const { rows } = await pool.query(
        'SELECT id, host_name AS "hostName", tunnel_url AS "tunnelUrl", is_active AS "isActive", peer_count AS "peerCount", updated_at AS "updatedAt" FROM vc_rooms WHERE is_active = TRUE ORDER BY updated_at DESC LIMIT 1'
      );
      return sendJson(res, 200, { room: rows[0] || null });
    }

    if (url.pathname === '/api/rooms/sync' && req.method === 'POST') {
      const body = await readJson(req);
      const id = String(body.id || 'default').slice(0, 64);
      const hostName = safeName(body.hostName || 'Host');
      const tunnelUrl = typeof body.tunnelUrl === 'string' && body.tunnelUrl.startsWith('https://')
        ? body.tunnelUrl.slice(0, 200)
        : '';
      const isActive = Boolean(body.isActive);
      const peerCount = Math.max(0, Math.min(6, Number(body.peerCount || 0)));

      await pool.query(
        `INSERT INTO vc_rooms (id, host_name, tunnel_url, is_active, peer_count, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (id) DO UPDATE SET
           host_name = EXCLUDED.host_name,
           tunnel_url = EXCLUDED.tunnel_url,
           is_active = EXCLUDED.is_active,
           peer_count = EXCLUDED.peer_count,
           updated_at = NOW()`,
        [id, hostName, tunnelUrl, isActive, peerCount]
      );
      return sendJson(res, 200, { ok: true });
    }

    // Serve the Discord-style VC portal page
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const htmlPath = path.join(__dirname, 'public', 'index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    console.error('[web-vc] Error:', err.message);
    sendJson(res, 500, { error: 'Server error' });
  }
});

initDb()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`[web-vc] Discord VC portal running at http://127.0.0.1:${PORT} (Postgres connected)`);
    });
  })
  .catch((err) => {
    console.error('[web-vc] Failed to connect to Postgres:', err.message);
    process.exit(1);
  });
