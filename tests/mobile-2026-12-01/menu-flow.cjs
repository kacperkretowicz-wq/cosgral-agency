const { webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const BASE='http://127.0.0.1:8731/';
const SITE=path.resolve(__dirname,'../../designkopia/cosgral-agency');
(async()=>{
 const browser=await webkit.launch({headless:true});
 try{
  const context=await browser.newContext({...devices['iPhone 14 Pro'],viewport:{width:393,height:852}});
  let page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(BASE,{waitUntil:'domcontentloaded'});await page.waitForTimeout(3000);
  await page.locator('#nav-toggle').click();
  const serviceToggle=page.locator('[data-nav-services-toggle]');
  await serviceToggle.dispatchEvent('click');await page.waitForTimeout(450);
  let serviceLinks=page.locator('.nav-overlay__sublist a');
  assert.equal(await serviceLinks.count(),6);
  for(const a of await serviceLinks.all())assert.ok((await a.innerText()).trim(),'empty service label');
  await serviceToggle.dispatchEvent('click');await serviceToggle.dispatchEvent('click');await page.waitForTimeout(450);
  assert.equal(await serviceToggle.getAttribute('aria-expanded'),'true');
  assert.ok(await serviceLinks.first().isVisible(),'rapid taps hide submenu labels');
  await serviceToggle.dispatchEvent('click');
  await page.locator('.nav-overlay__list a[data-i18n="nav.work"]').dispatchEvent('click');
  await page.waitForFunction(()=>!document.body.classList.contains('is-nav-menu-open'),{timeout:15000});
  await page.waitForFunction(()=>scrollY>1000,{timeout:15000});

  // Verify route state and service navigation on the portfolio page.
  await page.goto(BASE+'portfolio.html',{waitUntil:'domcontentloaded'});await page.waitForTimeout(900);
  await page.locator('#nav-toggle').click();await page.waitForTimeout(350);
  assert.equal(await page.locator('.nav-overlay__list a[data-i18n="nav.work"]').getAttribute('aria-current'),'page','portfolio link is not current');
  assert.equal(await page.locator('.nav-overlay__list a[data-i18n="nav.services"]').getAttribute('aria-current'),null);
  await page.locator('[data-nav-services-toggle]').dispatchEvent('click');
  serviceLinks=page.locator('.nav-overlay__sublist a');
  await serviceLinks.first().dispatchEvent('click');
  await page.waitForFunction(()=>location.pathname.includes('/uslugi/tworzenie-stron-internetowych.html'),{timeout:15000});await page.waitForTimeout(900);
  await page.locator('#nav-toggle').click();await page.waitForTimeout(300);
  assert.equal(await page.locator('.nav-overlay__list a[data-i18n="nav.services"]').getAttribute('aria-current'),'page','service category is not current');
  assert.equal(await page.locator('.nav-overlay__sublist a[aria-current="page"]').count(),1,'service detail active state missing or ambiguous');
  assert.ok((await page.locator('.nav-overlay__sublist a[aria-current="page"]').innerText()).trim());
  await page.goBack();await page.waitForFunction(()=>location.pathname.includes('portfolio.html'),{timeout:15000});await page.waitForTimeout(800);
  await page.locator('#nav-toggle').click();await page.waitForTimeout(250);
  assert.equal(await page.locator('.nav-overlay__list a[data-i18n="nav.work"]').getAttribute('aria-current'),'page','back navigation left stale menu state');
  await page.goBack();await page.waitForFunction(()=>location.pathname.endsWith('/')||location.pathname.endsWith('index.html'),{timeout:15000});await page.waitForTimeout(800);
  await page.goForward();await page.waitForFunction(()=>location.pathname.includes('portfolio.html'),{timeout:15000});await page.waitForTimeout(800);
  await page.locator('#nav-toggle').click();await page.waitForTimeout(250);
  assert.equal(await page.locator('.nav-overlay__list a[data-i18n="nav.work"]').getAttribute('aria-current'),'page','forward navigation did not refresh active state');
  await page.screenshot({path:'/workspace/cosgral-mobile-2026-12-01/screens/after-menu-portfolio.png'});

  const portfolioRoutes=fs.readdirSync(SITE).filter(f=>f.startsWith('portfolio-')&&f.endsWith('.html'));
  const serviceRoutes=fs.readdirSync(path.join(SITE,'uslugi')).filter(f=>f.endsWith('.html')&&f!=='_template.html').map(f=>'uslugi/'+f);
  for(const route of ['o-nas.html','portfolio.html',...portfolioRoutes,...serviceRoutes]){
   await page.close();page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(BASE+route,{waitUntil:'domcontentloaded'});await page.waitForTimeout(350);await page.locator('#nav-toggle').click();await page.waitForTimeout(220);
   const current=await page.locator('.nav-overlay__list > li > a[aria-current="page"]').count();assert.equal(current,1,`${route}: main menu current item missing`);
   if(route.startsWith('uslugi/'))assert.equal(await page.locator('.nav-overlay__sublist a[aria-current="page"]').count(),1,`${route}: service detail current item missing`);
   assert.equal(await page.locator('.nav-overlay__sublist a').count(),6,`${route}: service labels missing from cube menu`);
   const labels=await page.locator('.nav-overlay__list a').allTextContents();assert.ok(labels.some(x=>x.trim()==='USŁUGI'||x.trim()==='Usługi'),`${route}: main menu label missing`);
  }
  const reduced=await browser.newContext({...devices['iPhone 14 Pro'],viewport:{width:393,height:852},reducedMotion:'reduce'});
  const reducedPage=await reduced.newPage();reducedPage.setDefaultTimeout(15000);
  await reducedPage.goto(BASE+'portfolio.html',{waitUntil:'domcontentloaded'});await reducedPage.waitForTimeout(1200);
  await reducedPage.locator('#nav-toggle').click();await reducedPage.locator('[data-nav-services-toggle]').dispatchEvent('click');
  assert.ok(await reducedPage.locator('.nav-overlay__sublist a').first().isVisible(),'reduced motion hides service labels');
  await reduced.close();
  assert.deepEqual(errors,[],'console page errors in menu flows');
  console.log('PASS menu navigation, current page, subpage, back/forward, rapid toggle and reduced-motion flows');
  await context.close();
 }finally{await browser.close();}
})();
