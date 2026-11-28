// Run tests/admin-preview.cjs and the local server first, then start Edge headless
// with --remote-debugging-port=9223. This runner uses only mocked database data.
const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  let targets;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { targets = await (await fetch('http://127.0.0.1:9223/json/list')).json(); break; }
    catch (error) { if (attempt === 49) throw error; await new Promise(resolve => setTimeout(resolve, 100)); }
  }
  const target = targets.find(target => target.type === 'page');
  if (!target) throw new Error('Headless browser page unavailable');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let sequence = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (!pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id); pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error))); else resolve(message.result);
  };
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => (await call('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const directory = path.join(__dirname, '../node_modules/.cache/admin-preview');
  try {
    for (const view of [
      { name: 'desktop', width: 1440, height: 1000, hash: '' },
      { name: 'mobile', width: 390, height: 900, hash: '' },
      { name: 'rsvp', width: 1440, height: 950, hash: '#rsvp' },
      { name: 'dialog', width: 390, height: 900, hash: '#dialog' },
      { name: 'stats', width: 1440, height: 950, hash: '#stats' }
    ]) {
      await call('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.width < 600 });
      await call('Page.navigate', { url: 'http://127.0.0.1:8080/node_modules/.cache/admin-preview/?view=' + view.name + view.hash });
      let report;
      for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 100));
        report = await evaluate('document.documentElement.dataset.qa');
        if (report) break;
      }
      if (!report) throw new Error(view.name + ': QA timed out');
      const checks = JSON.parse(report);
      if (checks.failed) throw new Error(view.name + ': ' + checks.failed);
      const layout = await evaluate('({width: innerWidth, content: document.documentElement.scrollWidth, dialogFits: !document.querySelector("#guest-dialog").open || (document.querySelector("#guest-dialog").getBoundingClientRect().right <= innerWidth && document.querySelector("#guest-dialog").getBoundingClientRect().left >= 0)})');
      if (layout.content > layout.width || !layout.dialogFits) throw new Error(view.name + ': content overflows viewport ' + JSON.stringify(layout));
      await evaluate('document.activeElement?.blur()');
      const screenshot = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(directory, view.name + '.png'), Buffer.from(screenshot.data, 'base64'));
      console.log(view.name + ': ' + checks.passed + ' interaction checks passed; layout fits ' + layout.width + 'px');
    }
  } finally { await call('Browser.close'); socket.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
