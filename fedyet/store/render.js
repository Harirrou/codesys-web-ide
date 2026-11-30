const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const mark = require('./mark.js');
const dir = __dirname; const css = fs.readFileSync(path.join(dir,'common.css'),'utf8');
const bg = `radial-gradient(120% 90% at 50% 0%, #22386B 0%, #142449 45%, #0A1226 100%)`;
const img = n => 'file://' + path.join(dir, n);
const shots = '/tmp/claude-0/-home-user-codesys-web-ide/6b6513e5-d4bf-5848-8616-a26bf7dc1d01/scratchpad/shots/';

const icon = `<div style="width:512px;height:512px;background:radial-gradient(70% 70% at 50% 42%, #1F3566 0%, #101B33 70%, #0B1328 100%);position:relative">
 <div style="position:absolute;inset:0">${mark('i')}</div></div>`;

const pets = ['dog','cat','rabbit','bird','reptile','fish'];
const pos = [[640,70,150],[820,40,120],[800,200,150],[640,265,120],[900,330,110],[760,370,100]];
const feature = `<div style="width:1024px;height:500px;background:${bg};position:relative;overflow:hidden;font-family:Fig;color:#fff">
 <div style="position:absolute;left:-120px;top:-160px;width:600px;height:600px;border-radius:50%;background:radial-gradient(circle,#2E6BD655,transparent 65%)"></div>
 <div style="position:absolute;right:-80px;bottom:-200px;width:620px;height:620px;border-radius:50%;background:radial-gradient(circle,#6EE7B733,transparent 65%)"></div>
 <div style="position:absolute;left:64px;top:96px;width:560px">
  <div style="display:flex;align-items:center;gap:16px">
   <div style="width:96px;height:96px;border-radius:26px;background:#101B33;box-shadow:0 0 0 1px #ffffff1a">${mark('f')}</div>
   <div style="font-family:Bric;font-size:72px;line-height:1;letter-spacing:-1px">Pet Window</div>
  </div>
  <div style="margin-top:28px;font-size:34px;line-height:1.22;font-weight:600">Fed? Walked? Medicine given?<br><span style="color:#8FE3C3">Everyone at home sees it.</span></div>
  <div style="margin-top:22px;display:inline-flex;align-items:center;gap:10px;padding:10px 18px;border-radius:999px;background:#6EE7B71f;border:1px solid #6EE7B755;font-size:20px;font-weight:600;color:#A9F0D3">
   <span style="width:10px;height:10px;border-radius:50%;background:#6EE7B7"></span>Good to walk · best time 8:00 PM</div>
 </div>
 ${pets.map((p,i)=>{const [x,y,s]=pos[i];return `<div style="position:absolute;left:${x}px;top:${y}px;width:${s}px;height:${s}px;border-radius:50%;padding:5px;background:linear-gradient(135deg,#5BB0FF,#6EE7B7);box-shadow:0 0 30px #5BB0FF55"><img src="${img(p+'.png')}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;background:#101B33"></div>`}).join('')}
</div>`;

const caps = [
 ['75','See what\'s been done','Fed, walked or given medicine, and by whom.'],
 ['72','Know when to walk','Feels-like, pavement heat, rain and the best hour.'],
 ['15','Who did what, today','A clear timeline for every pet, with undo.'],
 ['23','Nothing slips','Daily meals to yearly vaccines, all in one list.'],
 ['24','Never run out','Food and medicine counted down from real use.'],
 ['17','Every kind of pet','Dogs, cats, rabbits, birds, fish, reptiles and more.'],
];
// Crop off the status bar (top 110px) and the navigation bar (bottom 140px) of the 1080x2340 shots.
const shot = ([n,t,s]) => `<div style="width:1080px;height:1920px;background:${bg};position:relative;overflow:hidden;font-family:Fig;color:#fff">
 <div style="position:absolute;left:50%;top:1150px;width:1200px;height:1200px;margin-left:-600px;border-radius:50%;background:radial-gradient(circle,#2E6BD644,transparent 62%)"></div>
 <div style="position:absolute;top:110px;left:0;right:0;text-align:center;padding:0 70px">
  <div style="font-family:Bric;font-size:84px;line-height:1.05;letter-spacing:-1px">${t}</div>
  <div style="margin-top:22px;font-size:40px;line-height:1.3;color:#C9D6F2;font-weight:500">${s}</div>
 </div>
 <div style="position:absolute;left:150px;top:470px;width:780px;height:1560px;border-radius:56px;overflow:hidden;box-shadow:0 30px 90px #00000099,0 0 0 2px #ffffff22">
  <div style="width:780px;height:1576px;background:url(${'file://'+shots+n+'.png'}) 0 -79px / 780px auto no-repeat"></div>
 </div>
</div>`;

(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const go = async (html, w, h, out, type='png') => {
    await p.setViewportSize({width:w,height:h});
    const f = path.join(dir,'_page.html');
    fs.writeFileSync(f, `<html><head><style>${css}</style></head><body>${html}</body></html>`);
    await p.goto('file://'+f); await p.waitForLoadState('load');
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({path: path.join(dir,out), type, ...(type==='jpeg'?{quality:92}:{})});
  };
  await go(icon,512,512,'icon-512.png');
  await go(feature,1024,500,'feature-1024x500.png');
  for (let i=0;i<caps.length;i++) await go(shot(caps[i]),1080,1920,`phone-${i+1}.png`);
  await b.close();
})();
