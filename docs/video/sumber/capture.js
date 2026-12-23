// Captures page regions at high DPR, plus timeline-locked patches of the live demos.
const { chromium } = require('playwright');
const fs = require('fs'), crypto = require('crypto');
const LANG = process.argv[2] || 'en', FPS = 30;
const OUT = `cap/${LANG}`; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const URL_ = 'file:///home/user/katagonia-live/web/index.html?lang=' + LANG;
const meta = { regions: {}, rects: {}, patches: {} };

const fakeSpeech = () => {
  window.webkitSpeechRecognition = window.SpeechRecognition = class {
    start() { window.__rec = this; } stop() {}
  };
  window.__say = (txt, fin) => { const r = [{ transcript: txt }]; r.isFinal = fin; window.__rec.onresult({ resultIndex: 0, results: [r] }); };
};

(async () => {
  const b = await chromium.launch();
  async function open(dpr, hideNav) {
    const p = await b.newPage({ viewport: { width: 1440, height: 824 }, deviceScaleFactor: dpr });
    await p.clock.install({ time: new Date('2026-12-23T09:00:00') });
    await p.addInitScript(fakeSpeech);
    await p.goto(URL_, { waitUntil: 'load' });
    await p.evaluate(async () => { document.querySelectorAll('img').forEach(i => i.loading = 'eager'); await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => console.log('IMG', i.src)))); });
    await p.addStyleTag({ content: '.toast{display:none!important}' + (hideNav ? '.navbar{visibility:hidden!important}' : '') });
    await p.clock.pauseAt(new Date('2026-12-23T09:01:00'));
    return p;
  }
  const sync = (p, ms) => p.evaluate((ms) => document.getAnimations().forEach(a => { if (a instanceof CSSTransition) a.finish(); else { a.pause(); a.currentTime = ms; } }), ms);
  async function region(p, name, y, h, dpr) {
    await sync(p, 300);
    await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true, clip: { x: 0, y, width: 1440, height: h } });
    meta.regions[name] = { y, h, dpr };
  }
  async function patch(p, name, clip, frames, dpr, step) {
    const list = []; const seen = {}; fs.mkdirSync(`${OUT}/${name}`);
    clip = { x: Math.round(clip.x), y: Math.round(clip.y), width: Math.round(clip.width), height: Math.round(clip.height) };
    for (let f = 0; f < frames; f++) {
      await step(f); await sync(p, f / FPS * 1000);
      const buf = await p.screenshot({ fullPage: true, clip });
      const k = crypto.createHash('md5').update(buf).digest('hex');
      if (!(k in seen)) { seen[k] = Object.keys(seen).length; fs.writeFileSync(`${OUT}/${name}/${seen[k]}.png`, buf); }
      list.push(seen[k]);
    }
    meta.patches[name] = { clip, frames: list, count: Object.keys(seen).length };
    console.log(name, frames, 'frames', Object.keys(seen).length, 'unique');
  }
  const box = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; }, sel);
  const T = async (p, ms) => p.clock.runFor(ms);

  // chrome: generic, unbranded menu bar + browser bar
  { const p = await b.newPage({ viewport: { width: 1440, height: 76 }, deviceScaleFactor: 4 });
    await p.setContent(`<style>*{box-sizing:border-box;margin:0}body{font:500 13px "Liberation Sans",Arial;color:#222}
    .m{height:26px;background:#e9ebf1;display:flex;align-items:center;gap:20px;padding:0 16px}.m b{font-weight:700}.m i{margin-left:auto;font-style:normal}
    .b{height:50px;background:#f7f8fb;border-bottom:1px solid #d9dce6;display:flex;align-items:center;padding:0 18px;position:relative}
    .d{width:12px;height:12px;border-radius:50%;background:#c9cddb;margin-right:8px}.u{position:absolute;left:470px;width:500px;height:30px;border-radius:8px;background:#e8eaf1;text-align:center;line-height:30px;font-size:14px;color:#333a55}</style>
    <div class="m"><b>Browser</b><span>File</span><span>Edit</span><span>View</span><span>Window</span><i>Wed 9:41</i></div><div class="b"><div class="d"></div><div class="d"></div><div class="d"></div><div class="u">katagonia.live</div></div>`);
    await p.screenshot({ path: `${OUT}/chrome.png` }); await p.close(); }

  let p = await open(4, false);
  for (const [k, s] of Object.entries({ t1: '.ht-1', t2: '.ht-2', better: '.hero-better', c1: '.fcard--light', c2: '.fcard--red', c3: '.fcard--orange', stage: '#captionStage', bar: '.caption-bar', tl: '#translator', tlIn: '#tlInput', tlOut: '#tlOutput', rec: '#recorder', recText: '#recText', uc: '.uc-grid', ucT: '.uc-title', plans: '.plans', pro: '.plan-amount[data-plan=pro]', price: '#pricing', features: '#features', live: '#live-captions', trans: '#translate', keep: '#keep-detail', use: '#use-cases' })) meta.rects[k] = await box(p, s);
  const R = meta.rects;
  await region(p, 'hero', 0, 1800, 4);
  await p.close();

  // live captions: the site's own auto-typing demo, from its third line
  p = await open(4, true);
  const first = await p.evaluate(() => 0) || 0;
  const line3 = LANG === 'id' ? 'Selamat datang di k' : 'Welcome to K';
  for (let i = 0; i < 2000; i++) { await T(p, 20); if ((await p.textContent('#captionText')).length === 1 && line3.startsWith(await p.textContent('#captionText')) && (await p.evaluate(() => 1))) { if (i > 300) break; } }
  // make sure it's really line 3 (EN 'W', ID 'S' appears for both line 2 and 3)
  if (LANG === 'id') { const t0 = await p.textContent('#captionText'); for (let i = 0; i < 40; i++) await T(p, 25); if (!(await p.textContent('#captionText')).startsWith('Selamat d')) { for (let i = 0; i < 2000; i++) { await T(p, 20); if ((await p.textContent('#captionText')).length === 1) break; } } }
  await region(p, 'live', Math.round(R.live.y) - 40, 865, 4);
  const st = R.stage; let acc = 0; const step33 = f => { const want = Math.round((f + 1) * 1000 / FPS); const d = want - acc; acc = want; return T(p, d); };
  await patch(p, 'live', { x: st.x + 10, y: R.bar.y - 8, width: st.width - 20, height: R.bar.height + 16 }, 240, 4, step33);
  await p.close();

  // translator: site code driven by scripted speech; last word 2.1 s, sentence final at 2.9 s
  p = await open(4, true); acc = 0;
  await p.click('#tlMic', { force: true });
  const src = "Good morning, everyone. Welcome to today's meeting."; const words = src.split(' ');
  await region(p, 'trans', Math.round(R.trans.y) - 20, 805, 4);
  const at = words.map((_, i) => Math.round((0.8 + i * 0.27) * FPS));
  await patch(p, 'trans', { x: R.tl.x + 1, y: R.tl.y + 1, width: R.tl.width - 2, height: R.tl.height - 2 }, 200, 4, async f => {
    const i = at.indexOf(f); if (i >= 0) await p.evaluate(s => __say(s, false), words.slice(0, i + 1).join(' '));
    if (f === at[at.length - 1] + 24) await p.evaluate(s => __say(s, true), src);
    await step33(f);
  });
  await p.close();

  // recorder
  p = await open(4, true); acc = 0;
  await p.click('#recMic', { force: true });
  const demo = LANG === 'id' ? ['Selamat pagi semuanya. Selamat datang di konferensi Katagonia Live!', 'Teks muncul saat Anda berbicara.'] : ['Good morning, everyone. Welcome to Katagonia Live conference!', 'Captions appear as you speak.'];
  await p.evaluate(s => __say(s, true), demo[0]);
  await region(p, 'keep', Math.round(R.keep.y), 785, 4);
  const w2 = demo[1].split(' '); const at2 = w2.map((_, i) => Math.round((0.5 + i * 0.4) * FPS));
  await patch(p, 'keep', { x: R.rec.x + 1, y: R.rec.y + 1, width: R.rec.width - 2, height: R.rec.height - 2 }, 130, 4, async f => {
    const i = at2.indexOf(f); if (i >= 0) await p.evaluate(s => __say(s, false), w2.slice(0, i + 1).join(' '));
    await step33(f);
  });
  await p.close();

  p = await open(4, true);
  await region(p, 'use', Math.round(R.use.y), 783, 4);
  await region(p, 'price', Math.round(R.price.y) - 20, 1000, 4);
  await p.close();
  fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 1));
  console.log(JSON.stringify(R));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
