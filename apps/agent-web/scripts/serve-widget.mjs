import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

const port = Number(process.env.AGENT_WEB_PORT || 5174);
const distWidgetPath = resolve(process.cwd(), 'dist/widget.js');

const previewHtml = `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>ERP Agent FAB Widget Preview</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f2f4f6; margin: 0; padding: 40px; color: #191f28; }
      code { background: #e8f3ff; color: #1b64da; padding: 2px 6px; border-radius: 6px; }
    </style>
  </head>
  <body>
    <h1>FAB 위젯 단독 미리보기</h1>
    <p>이 서버는 <code>http://localhost:${port}/widget.js</code> IIFE 번들을 서빙합니다.</p>
    <script
      src="http://localhost:${port}/widget.js"
      data-auth-endpoint="http://localhost:8080"
      data-agent-api="http://localhost:3002"
    ></script>
  </body>
</html>`;

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-cache');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = (req.url || '/').split('?')[0];

  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok', service: 'agent-web', widgetBuilt: existsSync(distWidgetPath) }));
    return;
  }

  if (url === '/widget.js' || url === '/dist/widget.js') {
    if (!existsSync(distWidgetPath)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('widget.js is building...');
      return;
    }
    const content = readFileSync(distWidgetPath);
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(content);
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(previewHtml);
});

server.listen(port, () => {
  console.log(`[agent-web] serving dist/widget.js at http://localhost:${port}/widget.js`);
});
