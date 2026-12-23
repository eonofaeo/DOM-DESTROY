const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function normalizeTargetUrl(raw) {
  let input = String(raw || '').trim();
  if (!input) return null;

  // Built-in local targets shorthand
  const lower = input.toLowerCase();
  if (lower === 'nexus' || lower === 'nexus-news' || lower === 'news') {
    return { local: '/targets/nexus-news.html', display: 'nexus-grid.local' };
  }
  if (lower === 'kuro' || lower === 'kuro-corp' || lower === 'corp') {
    return { local: '/targets/kuro-corp.html', display: 'kuro-systems.local' };
  }
  if (lower === 'synth' || lower === 'cyber-store' || lower === 'store') {
    return { local: '/targets/cyber-store.html', display: 'synth-market.local' };
  }

  if (!/^https?:\/\//i.test(input)) {
    // If user typed a single word without a dot (e.g. "wikipedia"), append .com
    if (!input.includes('.') && !input.includes('localhost')) {
      input = `${input}.com`;
    }
    input = `https://${input}`;
  }

  try {
    const parsed = new URL(input);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // Block loopback/private IPs to prevent SSRF
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return { remote: parsed.toString(), display: parsed.hostname };
  } catch {
    return null;
  }
}

function fetchWithRedirects(targetUrl, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (err) {
      return reject(err);
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(
      parsed,
      {
        method: 'GET',
        timeout: 12000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Upgrade-Insecure-Requests': '1',
        },
      },
      (res) => {
        const status = res.statusCode || 200;
        if (
          [301, 302, 303, 307, 308].includes(status) &&
          res.headers.location &&
          redirectsLeft > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          return fetchWithRedirects(nextUrl, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
        }

        const chunks = [];
        let totalBytes = 0;
        const MAX_BYTES = 8 * 1024 * 1024;

        res.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes <= MAX_BYTES) {
            chunks.push(chunk);
          }
        });

        res.on('end', () => {
          const rawBuf = Buffer.concat(chunks);
          const enc = (res.headers['content-encoding'] || '').toLowerCase();

          const finish = (buf) =>
            resolve({
              status,
              headers: res.headers,
              finalUrl: parsed.toString(),
              body: buf,
            });

          if (enc.includes('gzip')) {
            zlib.gunzip(rawBuf, (e, out) => finish(e ? rawBuf : out));
          } else if (enc.includes('deflate')) {
            zlib.inflate(rawBuf, (e, out) => finish(e ? rawBuf : out));
          } else if (enc.includes('br')) {
            zlib.brotliDecompress(rawBuf, (e, out) => finish(e ? rawBuf : out));
          } else {
            finish(rawBuf);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
    req.on('error', reject);
    req.end();
  });
}

function injectBridgeIntoHtml(html, finalUrl) {
  let out = html;

  // Strip meta CSP tags that would block our destruction bridge
  out = out.replace(
    /<meta[^>]+http-equiv\s*=\s*["']?Content-Security-Policy["']?[^>]*>/gi,
    ''
  );
  // Remove existing <base> tags so ours takes precedence
  out = out.replace(/<base\b[^>]*>/gi, '');

  const safeBase = finalUrl.replace(/"/g, '&quot;');
  const headInjection = `<base href="${safeBase}">\n<style>html,body{scroll-behavior:auto!important;}</style>`;

  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b([^>]*)>/i, `<head$1>\n${headInjection}`);
  } else {
    out = `<head>${headInjection}</head>\n${out}`;
  }

  const bridgeTag = `\n<script src="/desolate-bridge.js"></script>`;
  if (/<\/body>/i.test(out)) {
    out = out.replace(/<\/body>/i, `${bridgeTag}\n</body>`);
  } else {
    out += bridgeTag;
  }
  return out;
}

function sendErrorPage(res, targetDisplay, errMsg) {
  const safeHost = String(targetDisplay || 'Target')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const safeErr = String(errMsg || 'Connection unreachable')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${safeHost} — Target Mirror Fallback</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;background:#090b0f;color:#e6eaf0;font-family:Inter,system-ui,sans-serif;padding:48px 32px;line-height:1.5}
  .wrap{max-width:880px;margin:0 auto}
  .badge{display:inline-flex;align-items:center;gap:8px;font-family:monospace;font-size:12px;color:#ff2a4b;border:1px solid rgba(255,42,75,0.3);background:rgba(255,42,75,0.08);padding:6px 12px;border-radius:8px;margin-bottom:20px}
  h1{font-size:32px;font-weight:600;letter-spacing:-0.02em;margin-bottom:10px}
  .sub{color:#8b95a5;font-size:15px;margin-bottom:28px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;margin-bottom:28px}
  .card{background:#11141b;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:20px}
  .card h3{font-size:15px;font-weight:600;margin-bottom:6px;color:#f3f5f8}
  .card p{font-size:13px;color:#8b95a5;margin-bottom:14px}
  .btn{display:inline-block;background:#1a1f29;color:#f3f5f8;border:1px solid rgba(255,255,255,0.12);padding:8px 14px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:500}
  .btn:hover{border-color:#ff2a4b;color:#fff}
  .note{font-family:monospace;font-size:12px;color:#6c7686;border-top:1px solid rgba(255,255,255,0.08);padding-top:16px}
</style>
</head>
<body>
  <div class="wrap">
    <div class="badge">LIVE BREACH UNREACHABLE // SANDBOX FALLBACK NODE</div>
    <h1>Could not reach ${safeHost} directly</h1>
    <p class="sub">Reason: ${safeErr}. You can still destroy this diagnostic node right now, or breach one of the local live cyber-targets below.</p>
    <div class="grid">
      <div class="card">
        <h3>Nexus Grid News</h3>
        <p>Live multi-column cybernetic news portal with articles, headlines, and media cards ready for demolition.</p>
        <a class="btn" href="/targets/nexus-news.html">Open Nexus Grid</a>
      </div>
      <div class="card">
        <h3>Kuro Systems Corp</h3>
        <p>Minimalist enterprise dashboard & telemetry matrix with pricing tiers, metrics, and interactive controls.</p>
        <a class="btn" href="/targets/kuro-corp.html">Open Kuro Systems</a>
      </div>
      <div class="card">
        <h3>Synth Market</h3>
        <p>Cyberware storefront grid with hardware cards, specifications, and banners to shatter apart.</p>
        <a class="btn" href="/targets/cyber-store.html">Open Synth Market</a>
      </div>
    </div>
    <div class="note">DESOLATE ONLINE PROXY // Tip: Switch to Combat Mode and click anywhere to fire at these fallback cards too.</div>
  </div>
  <script src="/desolate-bridge.js"></script>
</body>
</html>`;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

function serveStatic(req, res, pathname) {
  let cleanPath = decodeURIComponent(pathname.split('?')[0]);
  if (cleanPath === '/') cleanPath = '/index.html';

  const absPath = path.normalize(path.join(PUBLIC_DIR, cleanPath));
  if (!absPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(absPath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);

  if (reqUrl.pathname === '/api/proxy') {
    const rawTarget = reqUrl.searchParams.get('url') || '';
    const resolved = normalizeTargetUrl(rawTarget);
    if (!resolved) {
      return sendErrorPage(res, rawTarget || 'Invalid URL', 'Invalid or disallowed target address');
    }
    if (resolved.local) {
      res.writeHead(302, { Location: resolved.local });
      return res.end();
    }

    try {
      const result = await fetchWithRedirects(resolved.remote);
      const ct = (result.headers['content-type'] || 'text/html').toLowerCase();

      if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) {
        const html = injectBridgeIntoHtml(result.body.toString('utf8'), result.finalUrl);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'X-Desolate-Final-Url': result.finalUrl,
        });
        return res.end(html);
      }

      res.writeHead(result.status, {
        'Content-Type': result.headers['content-type'] || 'application/octet-stream',
      });
      return res.end(result.body);
    } catch (err) {
      return sendErrorPage(res, resolved.display, err.message);
    }
  }

  if (reqUrl.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, app: 'DESOLATE ONLINE' }));
  }

  return serveStatic(req, res, reqUrl.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`DESOLATE ONLINE listening at http://localhost:${PORT}`);
});
