const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const BASE='http://127.0.0.1:8731/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(BASE+'portfolio.html',{waitUntil:'domcontentloaded'});await page.waitForTimeout(1000);
  const reject=page.locator('.cookie-banner__btn--reject');if(await reject.count())await reject.click();
  await page.locator('#nav-toggle').click({force:true});await page.waitForFunction(()=>document.querySelector('#nav-overlay')?.classList.contains('is-open'));await page.waitForTimeout(300);
  const service=page.locator('#nav-overlay [data-nav-services-toggle]');
  await page.waitForFunction(()=>{const a=document.querySelector('#nav-overlay [data-nav-services-toggle]');return !!a&&getComputedStyle(a).opacity!=='0'&&a.getBoundingClientRect().width>0});
  const serviceBox=await service.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}});
  await page.mouse.click(serviceBox.x+serviceBox.w/2,serviceBox.y+serviceBox.h/2);
  await page.waitForFunction(()=>document.querySelector('#nav-overlay [data-nav-services-toggle]')?.getAttribute('aria-expanded')==='true',{timeout:15000});
  assert.ok(await page.locator('.nav-overlay__list [data-nav-services-toggle]').isVisible(),'USŁUGI label disappeared when submenu opened');
  assert.ok(await page.locator('.nav-overlay__sublist a').first().isVisible(),'mouse open hides service labels');
  const firstService=page.locator('.nav-overlay__sublist a').first();const firstBox=await firstService.boundingBox();
  await page.mouse.click(firstBox.x+firstBox.width/2,firstBox.y+firstBox.height/2);
  await page.waitForTimeout(500);
  await page.waitForFunction(()=>location.pathname.includes('/uslugi/tworzenie-stron-internetowych.html'),{timeout:15000});await page.waitForTimeout(500);
  await page.locator('#nav-toggle').click({force:true});await page.waitForTimeout(300);
  assert.equal(await page.locator('.nav-overlay__list > li > a[aria-current="page"]').count(),1,'mouse navigation current item is ambiguous');
  assert.equal(await page.locator('.nav-overlay__sublist a[aria-current="page"]').count(),1,'mouse navigation service item is not current');
  assert.deepEqual(errors,[],'desktop mouse menu page errors');
  console.log('PASS desktop Chromium mouse menu: open, submenu labels, service navigation and active state');
  await context.close();
 }finally{await browser.close();}
})();
