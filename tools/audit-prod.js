const { chromium } = require('@playwright/test');

const target = process.argv[2];
if (!target) {
  console.error('Usage: npm run audit:prod -- https://your-site.example');
  process.exit(1);
}

const results = [];
function check(ok, label, detail = '') {
  results.push({ ok, label, detail });
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

(async () => {
  const url = new URL(target);
  const local = /^(localhost|127\.0\.0\.1)$/.test(url.hostname);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  let response;
  try {
    response = await page.goto(target, { waitUntil: 'load', timeout: 20000 });
  } catch (e) {
    check(false, 'Page loads', e.message);
    await browser.close();
    process.exit(1);
  }

  check(!!response && response.ok(), 'Page loads', response ? `HTTP ${response.status()}` : 'no response');
  const headers = response ? response.headers() : {};
  check(url.protocol === 'https:' || local, 'HTTPS (or localhost)', url.protocol);
  const csp = headers['content-security-policy'] || '';
  check(/default-src\s+'none'/.test(csp), 'CSP header present', csp ? 'found' : 'missing');
  const scriptSrc = (csp.match(/script-src\s+([^;]+)/i) || [])[1] || '';
  check(!!scriptSrc && !/'unsafe-inline'/.test(scriptSrc), 'CSP scripts locked down');
  const indexCache = headers['cache-control'] || '';
  check(/no-cache|max-age=0/.test(indexCache), 'index.html revalidates', indexCache || 'missing');

  const href = await page.getAttribute('link[rel="manifest"]', 'href').catch(() => null);
  check(!!href, 'Manifest linked', href || 'missing');
  if (href) {
    const manifestUrl = new URL(href, target).href;
    const manifestResponse = await page.request.get(manifestUrl);
    check(manifestResponse.ok(), 'Manifest loads', `HTTP ${manifestResponse.status()}`);
    const type = manifestResponse.headers()['content-type'] || '';
    check(/manifest/.test(type), 'Manifest content type', type || 'missing');
    let manifest = null;
    try {
      manifest = await manifestResponse.json();
    } catch (e) {}
    check(!!manifest, 'Manifest parses');
    if (manifest) {
      check(manifest.display === 'fullscreen', 'Fullscreen display', manifest.display || 'missing');
      const icons = manifest.icons || [];
      check(icons.length >= 2, 'Icons declared', `${icons.length}`);
      for (const icon of icons) {
        const iconResponse = await page.request.get(new URL(icon.src, manifestUrl).href);
        check(iconResponse.ok(), `Icon ${icon.sizes || ''}`, `${icon.src} HTTP ${iconResponse.status()}`);
      }
    }
  }

  const sw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return null;
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise(resolve => setTimeout(() => resolve(null), 6000)),
    ]);
    return reg ? { scope: reg.scope, script: reg.active ? reg.active.scriptURL : '' } : null;
  });
  check(!!sw, 'Service worker active', sw ? sw.script : 'not registered');
  if (sw) {
    const swResponse = await page.request.get(new URL('sw.js', target).href);
    const swCache = swResponse.headers()['cache-control'] || '';
    check(/no-cache/.test(swCache), 'sw.js is no-cache', swCache || 'missing');
  }

  check(errors.length === 0, 'No page errors', errors.join('; '));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'load' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 1, 'No horizontal overflow', `${overflow}px`);

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(async e => {
  console.error(e);
  process.exit(1);
});
