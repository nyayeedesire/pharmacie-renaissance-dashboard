const { chromium } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http');
exports.run = async function (run) {
  const root = path.resolve('public');
  const server = http.createServer((req, res) => {
    const file = path.join(root, req.url === '/' ? 'index.html' : req.url);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      'Content-Type',
      { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' }[
        path.extname(file)
      ] || 'application/octet-stream',
    );
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let b;
  try {
    b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
    const errors = [];
    const setup = async (width, context) => {
      const ctx =
        context ||
        (await b.newContext({
          viewport: { width, height: 850 },
          acceptDownloads: true,
          timezoneId: 'Africa/Lome',
        }));
      const p = await ctx.newPage();
      p.setDefaultTimeout(5000);
      p.on('pageerror', (e) => {
        console.error(e.stack);
        errors.push(e);
      });
      p.on('response', (r) => {
        if (r.status() >= 400 && r.url().startsWith(url)) errors.push(Error(r.url()));
      });
      await p.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
      await p.goto(url, { waitUntil: 'load' });
      await p.addStyleTag({
        content: '*{scroll-behavior:auto!important;transition:none!important;animation:none!important}',
      });
      return p;
    };
    await run(setup, url);
    if (errors.length) throw errors[0];
  } finally {
    if (b) await b.close();
    server.close();
  }
};
