const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const origins = { baseline: process.env.RPM_PERF_BASELINE, candidate: process.env.RPM_URL };

async function benchmark(browser, url, viewport) {
  const page = await browser.newPage({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  try {
    await page.goto(url);
    const tab = page.locator('#tabs [data-tab=platforms]');
    await tab.waitFor({ state: 'attached' });
    const details = tab.locator('xpath=ancestor::details[1]/summary');
    if (await details.count()) await details.click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const before = await cdp.send('Runtime.getHeapUsage');
    const result = await page.evaluate(async () => {
      const now = performance.now();
      document.querySelector('#tabs [data-tab=platforms]').click();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const renderMs = performance.now() - now;
      const panel = document.querySelector('#panel');
      const scroller = getComputedStyle(panel).overflowY === 'visible' ? document.scrollingElement : panel;
      const delta = scroller.scrollHeight - scroller.clientHeight;
      const frameMs = [];
      let time = performance.now();
      for (let frame = 1; frame <= 24; frame++) {
        scroller.scrollTop = delta * frame / 24;
        await new Promise(resolve => requestAnimationFrame(resolve));
        const next = performance.now();
        frameMs.push(next - time);
        time = next;
      }
      return { renderMs, frameMs, models: panel.querySelectorAll('[data-platform-model]').length, scrollPx: delta };
    });
    assert.ok(result.models >= 286);
    await cdp.send('HeapProfiler.collectGarbage');
    const after = await cdp.send('Runtime.getHeapUsage');
    return { ...result, heapDeltaBytes: after.usedSize - before.usedSize };
  } finally { await page.context().close(); }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN || undefined });
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 412, height: 915 }]) {
      for (const [label, url] of Object.entries(origins)) {
        const results = [];
        for (let i = 0; i < 3; i++) results.push(await benchmark(browser, url, viewport));
        console.log(JSON.stringify({ label, viewport, models: results[0].models, scrollPx: results[0].scrollPx,
          renderMs: median(results.map(result => result.renderMs)),
          scrollFrameMs: median(results.flatMap(result => result.frameMs)),
          heapDeltaBytes: median(results.map(result => result.heapDeltaBytes)) }));
      }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
