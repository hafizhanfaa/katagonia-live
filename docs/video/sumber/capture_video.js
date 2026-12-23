// node capture_video.js <framesDir> <startSec> <nFrames> : the site's own player code runs; the YouTube iframe is replaced by the clip's frames.
const { chromium } = require('playwright'); const fs = require('fs'), crypto = require('crypto');
const [dir, start, n] = process.argv.slice(2), OUT = 'cap/en', t0 = +start, N = +n, WORKERS = 3;
(async () => {
  const b = await chromium.launch(); const meta = JSON.parse(fs.readFileSync(`${OUT}/meta.json`)), R = meta.rects, st = R.stage;
  const clip = { x: Math.round(st.x) - 6, y: Math.round(st.y) - 6, width: Math.round(st.width) + 16, height: Math.round(R.lang.y + R.lang.height - st.y) + 14 };
  fs.rmSync(`${OUT}/livevid`, { recursive: true, force: true }); fs.mkdirSync(`${OUT}/livevid`, { recursive: true });
  async function worker(w) {
    const p = await b.newPage({ viewport: { width: 1440, height: 824 }, deviceScaleFactor: 4 });
    await p.clock.install({ time: new Date('2026-12-23T09:00:00') });
    await p.route(/jsdelivr|youtube|ytimg/, r => r.abort());
    await p.route(/clipframe\//, r => { const f = `${dir}/${r.request().url().split('clipframe/')[1]}`; r.fulfill({ body: fs.readFileSync(f), contentType: 'image/jpeg' }); });
    await p.addInitScript(() => { window.YT = { PlayerState: { ENDED: 0, PLAYING: 1 }, Player: class {
      constructor(el, o) { const i = document.createElement('img'); i.id = 'clip'; i.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block'; el.replaceWith(i); window.__yt = this; this.t = 0; this.o = o; setTimeout(() => o.events.onReady({ target: this }), 0); }
      playVideo() { this.o.events.onStateChange({ data: 1, target: this }); } getCurrentTime() { return this.t; } setOption() {} unloadModule() {} } }; });
    await p.goto('http://127.0.0.1:8099/index.php?lang=en', { waitUntil: 'load' });
    await p.addStyleTag({ url: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&display=swap' });
    await p.addStyleTag({ content: '.toast{display:none!important}.navbar{visibility:hidden!important}.reveal,.reveal.is-in{animation:none!important;transition:none!important;opacity:1!important}' });
    await p.evaluate(async () => { const c = document.querySelector('#captionText'); c.style.fontFamily = getComputedStyle(c).fontFamily.split(',')[0] + ',"Noto Sans JP",sans-serif'; await document.fonts.load('500 20px "Noto Sans JP"', 'そして、あらゆるイベントが世界規模の体験になります。'); document.querySelectorAll('.reveal').forEach(e => e.classList.add('is-in')); await document.fonts.ready; });
    await p.clock.pauseAt(new Date('2026-12-23T09:01:00')); await p.evaluate(() => document.querySelector('#stagePlay').click()); await p.clock.runFor(50); await p.waitForSelector('#clip'); await p.clock.runFor(200);
    for (let f = Math.floor(N * w / WORKERS); f < Math.floor(N * (w + 1) / WORKERS); f++) {
      await p.evaluate(async ([t, u]) => { __yt.t = t; const i = document.querySelector('#clip'); i.src = u; await i.decode(); }, [t0 + f / 30, `/clipframe/${String(f + 1).padStart(4, '0')}.jpg`]);
      await p.clock.runFor(100); await p.evaluate(() => document.getAnimations().forEach(a => { if (a instanceof CSSTransition) a.finish(); }));
      await p.screenshot({ fullPage: true, clip, path: `${OUT}/livevid/${f}.png` });
    }
    if (w === 1) meta.rects.barVid = await p.evaluate(() => { const r = document.querySelector('.caption-bar').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; });
    await p.close();
  }
  await Promise.all([...Array(WORKERS).keys()].map(worker));
  meta.patches.livevid = { clip, frames: [...Array(N).keys()], count: N }; fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta)); console.log('clip', clip, 'bar', meta.rects.barVid); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
