const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const BASE='http://127.0.0.1:8731/';
const SCREEN='/workspace/cosgral-mobile-2026-12-01/screens/';
const arrowGlyphs=/[→↗↑←↓↘↙↖↗︎]/u;
(async()=>{
 const errors=[];
 for(const [engine,browserType] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await browserType.launch({headless:true});
  try{
   const cases=engine==='webkit'?
    [['iphone14', {...devices['iPhone 14 Pro'],viewport:{width:393,height:852}}],['iphone-se',{...devices['iPhone SE'],viewport:{width:375,height:667}}],['desktop',{viewport:{width:1440,height:900}}]]:
    [['pixel7',{...devices['Pixel 7']}],['desktop',{viewport:{width:1440,height:900}}]];
   for(const [device,options] of cases){
    const context=await browser.newContext(options);const page=await context.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(`${engine}/${device} pageerror: ${e}`));
    page.on('console',m=>{if(m.type()==='error')errors.push(`${engine}/${device} console: ${m.text()}`);});
    for(const route of ['','portfolio.html']){
     await page.goto(BASE+route,{waitUntil:'domcontentloaded'});await page.waitForTimeout(1400);
     const reject=page.locator('.cookie-banner__btn--reject');if(await reject.count())await reject.click();
     const facts=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,text:document.body.innerText,nav:!!document.querySelector('#nav-toggle')}));
     assert.ok(facts.scroll<=facts.w+1,`${engine}/${device}/${route}: horizontal overflow ${facts.scroll}/${facts.w}`);
     assert.ok(facts.nav,`${engine}/${device}/${route}: menu missing`);
     assert.ok(!arrowGlyphs.test(facts.text),`${engine}/${device}/${route}: visible arrow glyph remains in UI copy`);
     if(device==='desktop')await page.screenshot({path:`${SCREEN}after-${engine}-${route?'portfolio':'home'}-desktop.png`});
     if(engine==='webkit'&&device==='iphone14'&&route===''){
      await page.evaluate(()=>{window.cosgralSmoothScroll?.lenis?.scrollTo?.(document.body.scrollHeight,{immediate:true});window.scrollTo(0,document.documentElement.scrollHeight);});
      await page.waitForTimeout(900);
      const footer=await page.locator('.contact-footer').boundingBox();
      assert.ok(footer&&footer.y<page.viewportSize().height,`home footer not visible after bottom scroll (${JSON.stringify(footer)})`);
      await page.screenshot({path:`${SCREEN}after-home-footer-iphone14.png`});
     }
    }
    await context.close();
   }
  }finally{await browser.close();}
 }
 assert.deepEqual(errors,[],'browser console errors');
 console.log('PASS device matrix: WebKit iPhone 14 Pro/iPhone SE/desktop; Chromium Pixel 7/desktop; home/portfolio overflow, visible arrow copy and console');
})();
