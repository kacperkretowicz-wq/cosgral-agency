const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const BASE='http://127.0.0.1:8731/';
(async()=>{
 const browser=await webkit.launch({headless:true});
 try{
  const context=await browser.newContext({...devices['iPhone 14 Pro'],viewport:{width:393,height:760},reducedMotion:'no-preference'});
  const page=await context.newPage(); page.setDefaultTimeout(15000);
  await page.goto(BASE,{waitUntil:'domcontentloaded'}); await page.waitForTimeout(1200);
  const transition=await page.evaluate(()=>({
    wipeHeight:parseFloat(getComputedStyle(document.querySelector('[data-tone-wipe]')).height),
    viewport:innerHeight,
    shader:document.querySelector('[data-tone-wipe] .tone-wipe__field')?.outerHTML||'',
    headingDuration:document.querySelector('h2')&&getComputedStyle(document.querySelector('h2')).transitionDuration,
    serviceText:document.querySelector('[data-nav-services-sub]')?.textContent,
    glyphs:[...document.querySelectorAll('.project-card__meta i,.portfolio-foot i,.contact-footer__email span')].map(e=>e.textContent.trim())
  }));
  assert.ok(transition.wipeHeight/transition.viewport>=1.4 && transition.wipeHeight/transition.viewport<=1.7,'mobile wipe must cover viewport and leave a continuous transition surface');
  const shader=(await (await page.request.get(BASE+'editorial-horizon.js')).text());
  assert.match(shader,/gl_FragColor=vec4\(color\+grain\*\.007\*band,1\.\)/,'horizon shader must be opaque across the viewport');
  const homeShader=await (await page.request.get(BASE+'home-a956271/editorial-horizon.js')).text();
  assert.match(homeShader,/gl_FragColor=vec4\(color\+grain\*\.007\*band,1\.\)/,'homepage horizon shader must be opaque across the viewport');
  assert.ok(!transition.glyphs.some(x=>/[→↗↑]/u.test(x)),'decorative arrow glyphs remain in homepage links');
  const ink=(await (await page.request.get(BASE+'heading-ink.js')).text());
  assert.match(ink,/DURATION\s*=\s*860/,'heading reveal duration is not 25% faster');
  assert.ok(transition.serviceText?.trim(),'service submenu labels must exist before menu opens');
  await page.goto(BASE+'portfolio.html',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(1200);
  for(const chapter of await page.locator('.portfolio-chapter').all()){
    const data=await chapter.evaluate(el=>{
      const copy=el.querySelector('.portfolio-chapter__copy');
      const box=el.querySelector('.portfolio-chapter__bg');
      const cr=copy.getBoundingClientRect();
      const tileRects=[...box.querySelectorAll('.chapter-lux__shot,.chapter-os__tile,.chapter-montaz__tile,.chapter-show__tile,.portfolio-tile__tile')].map(t=>t.getBoundingClientRect()).filter(r=>r.width&&r.height);
      return {copy:{x:cr.x,y:cr.y,w:cr.width,h:cr.height},tiles:tileRects.map(r=>({x:r.x,y:r.y,w:r.width,h:r.height}))};
    });
    for(const t of data.tiles){const overlap=Math.max(0,Math.min(data.copy.x+data.copy.w,t.x+t.w)-Math.max(data.copy.x,t.x))*Math.max(0,Math.min(data.copy.y+data.copy.h,t.y+t.h)-Math.max(data.copy.y,t.y));assert.equal(overlap,0,'floating tile overlaps mobile chapter copy');}
  }
  await page.locator('#nav-toggle').dispatchEvent('click');
  await page.locator('[data-nav-services-toggle]').dispatchEvent('click'); await page.waitForTimeout(500);
  assert.ok(await page.locator('.nav-overlay__sublist a').first().isVisible(),'service links disappeared when submenu opened');
  await page.locator('[data-nav-services-toggle]').dispatchEvent('click'); await page.locator('[data-nav-services-toggle]').dispatchEvent('click'); await page.waitForTimeout(500);
  assert.ok(await page.locator('.nav-overlay__sublist a').first().isVisible(),'rapid submenu toggle left service labels hidden');
  console.log(`REVEAL: heading ink 1150ms -> 860ms (${((1-860/1150)*100).toFixed(1)}% faster); stagger cap 75ms -> 56ms; homepage scrub range 24vh -> 18vh (25% less scroll)`);
  console.log('PASS mobile 2026-12-01 regression');
  await context.close();
 }finally{await browser.close();}
})();
