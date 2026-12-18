// Headless check of the Rift Road: start, wave, right and wrong answers, save, resume, next world.
// Needs puppeteer (npm install --no-save puppeteer). Run: node tools/test-rift.mjs 960x540
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const puppeteer = (await import(process.env.PUPPETEER_MODULE || 'puppeteer')).default;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [w,h] = (process.argv[2]||'480x270').split('x').map(Number);
const out = path.join(process.env.OUT_DIR || '/tmp', 'rift-'+w);
const browser = await puppeteer.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--ignore-gpu-blocklist'], protocolTimeout: 1800000 });
const page = await browser.newPage(); await page.setViewport({ width: w, height: h, isMobile: w<700, hasTouch: w<700 });
const errs=[]; page.on('pageerror', e => errs.push('PAGEERROR '+e.message)); page.on('console', m => { if (m.type()==='error' && !/manifest|ERR_FAILED/.test(m.text())) errs.push('CONSOLE '+m.text()); });
const log = (...a) => console.log(new Date().toISOString().slice(11,19), ...a);
await page.goto(pathToFileURL(path.join(HERE, '../dist/fnph-raid.html')).href);
await page.evaluate(() => localStorage.clear()); await page.reload();
await page.waitForFunction(() => document.querySelector('.riftRoadBtn'), { timeout: 120000 });
const S = () => page.evaluate(() => { const s = FNPHRiftSession.state(); return { mode: s.mode, phase: s.phase, stop: s.stop, queue: s.queue, units: s.units, q: s.q && s.q.prompt.slice(0,60) }; });
const until = async (fn, nudge, ms=300000) => { const t=Date.now(); while (Date.now()-t<ms) { if (await page.evaluate(fn)) return true; if (nudge) await page.evaluate(nudge); await new Promise(r=>setTimeout(r,500)); } throw new Error('timeout '+fn); };
await page.click('.riftRoadBtn');
await page.waitForSelector('#riftRoot [data-act=start]');
await page.click('#riftRoot [data-act=start]');
await until(() => FNPHRiftSession.state().mode==='play');
log('play', JSON.stringify(await S()));
await page.screenshot({ path: out+'-intro.png' });
// skip the intro and the walk
await until(() => !!FNPHRiftSession.state().q, () => { const G=FNPHRiftSession.G; if (G.phase==='intro') G.pT=G.T-10; if (G.phase==='walk') G.walkLeft=0; if (G.phase==='stopping') { G.pT=G.T-5; G.A.v=0; } });
log('wave', JSON.stringify(await S()));
await page.screenshot({ path: out+'-q.png' });
// right answer
const r1 = await page.evaluate(() => { const s=FNPHRiftSession.state(); const i=s.q.opts.indexOf(s.q.answer); document.querySelectorAll('.rfQ .rf-opt')[i].click(); return { i, before: s.units }; });
await new Promise(r=>setTimeout(r,3000));
log('after right', JSON.stringify(r1), JSON.stringify(await S()), 'stats', await page.evaluate(() => JSON.stringify(Object.keys(JSON.parse(localStorage.getItem('fnphraid.rift.v1'))))));
await until(() => { const s=FNPHRiftSession.state(); return s.q && !document.querySelector('.rfQ .rf-opt[disabled]'); });
// wrong answer by keyboard
const wrongKey = await page.evaluate(() => { const s=FNPHRiftSession.state(); const i=s.q.opts.findIndex(o=>o!==s.q.answer); return { i, id: s.q.prompt.slice(0,40) }; });
await page.keyboard.press(String(wrongKey.i+1));
await page.waitForSelector('.rfQ .rf-teach', { timeout: 60000 });
log('teach card:', (await page.$eval('.rfQ .rf-teach', t => t.innerText)).slice(0,200).replace(/\n/g,' | '));
await page.screenshot({ path: out+'-wrong.png' });
const sv = await page.evaluate(() => { const s=JSON.parse(localStorage.getItem('fnphraid.rift.v1')); return { answered: s.answered, right: s.right, queue: s.queue.length, seen: Object.keys(s.seen).length }; });
log('save', JSON.stringify(sv));
await page.keyboard.press('Enter');
// answer the rest of the wave right
for (let k=0;k<20;k++) {
  const ph = await page.evaluate(() => FNPHRiftSession.state().phase);
  if (ph!=='wave') break;
  await until(() => { const s=FNPHRiftSession.state(); return s.phase!=='wave' || (s.q && !document.querySelector('.rfQ .rf-opt[disabled]')); });
  await page.evaluate(() => { const s=FNPHRiftSession.state(); if (s.phase==='wave' && s.q) document.querySelectorAll('.rfQ .rf-opt')[s.q.opts.indexOf(s.q.answer)].click(); });
  await new Promise(r=>setTimeout(r,1200));
}
log('wave end', JSON.stringify(await S()));
await until(() => FNPHRiftSession.state().phase==='walk', () => { const G=FNPHRiftSession.G; if (G.phase==='clearing'||G.phase==='cleared') G.pT=G.T-10; });
log('walking again', JSON.stringify(await S()));
// exit and resume
await page.keyboard.press('Escape');
await page.waitForSelector('#riftRoot [data-act=exit]:not([hidden])', { timeout: 60000 }).catch(()=>{});
await page.screenshot({ path: out+'-pause.png' });
const pauseTxt = await page.$eval('#riftRoot', r => r.innerText.slice(0,300));
log('pause:', pauseTxt.replace(/\n/g,' | ').slice(0,200));
await page.evaluate(() => [...document.querySelectorAll('#riftRoot button')].find(b=>/Back to FNPH|Exit|Leave/i.test(b.textContent) && b.offsetParent)?.click());
await until(() => !document.querySelector('#riftRoot') || getComputedStyle(document.querySelector('#riftRoot')).display==='none');
log('home visible:', await page.evaluate(() => getComputedStyle(document.querySelector('#home')).display));
const qBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('fnphraid.rift.v1')).queue.length);
await page.click('.riftRoadBtn');
await page.waitForSelector('#riftRoot .rfMenu button');
log('menu on return:', (await page.$eval('#riftRoot .rfMenu', m => m.innerText)).replace(/\n/g,' | ').slice(0,300));
await page.screenshot({ path: out+'-resume.png' });
await page.evaluate(() => [...document.querySelectorAll('#riftRoot .rfMenu button')][0].click());
await until(() => FNPHRiftSession.state().mode==='play');
log('resumed', JSON.stringify(await S()), 'queue before', qBefore);
// force the end of the topic and blend into the next world
await page.evaluate(() => { const s=FNPHRiftSession.state().save; s.queue.length=0; const G=FNPHRiftSession.G; G.phase='walk'; G.walkLeft=0; });
await until(() => FNPHRiftSession.state().phase==='blend', null, 600000);
log('blending', JSON.stringify(await S()));
await new Promise(r=>setTimeout(r,6000));
await page.screenshot({ path: out+'-blend.png' });
await until(() => FNPHRiftSession.state().stop===1 && FNPHRiftSession.state().phase!=='blend', () => { const G=FNPHRiftSession.G; if (G.phase==='blend') G.blendT=G.T-10; }, 600000);
log('next world', JSON.stringify(await S()));
await page.screenshot({ path: out+'-world2.png' });
console.log(errs.join('\n') || 'no errors');
await browser.close();
