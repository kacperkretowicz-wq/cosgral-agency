const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const BASE=process.env.BASE_URL||'http://127.0.0.1:8732/';
(async()=>{
 const errors=[];
 for(const [name,type] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await type.launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width:1440,height:900}});
   const page=await context.newPage();page.setDefaultTimeout(15000);
   page.on('pageerror',e=>errors.push(`${name}: ${e}`));
   for(const route of ['','portfolio.html']){
    await page.goto(BASE+route,{waitUntil:'domcontentloaded'});await page.waitForTimeout(1400);
    const reject=page.locator('.cookie-banner__btn--reject');if(await reject.count())await reject.click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),`${name}/${route}: horizontal overflow`);
    await page.screenshot({path:`/tmp/before-${name}-${route?'portfolio':'home'}-desktop.png`});
   }
   await context.close();
  }finally{await browser.close();}
 }
 assert.deepEqual(errors,[],'desktop baseline browser errors');
 console.log('PASS desktop baseline captured at 1440x900 on Chromium and WebKit');
})();
