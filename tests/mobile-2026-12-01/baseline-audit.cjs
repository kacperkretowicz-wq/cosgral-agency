const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await webkit.launch({headless:true});
  try {
    const context = await browser.newContext({...devices['iPhone 14 Pro'], viewport:{width:393,height:760}});
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors=[]; page.on('pageerror', e=>errors.push(String(e)));
    await page.goto('http://127.0.0.1:8731/', {waitUntil:'domcontentloaded'});
    await page.waitForTimeout(5000);
    const report=await page.evaluate(()=>({
      tone:[...document.querySelectorAll('[data-tone-wipe]')].map(e=>({height:e.getBoundingClientRect().height,sticky:e.querySelector('.tone-wipe__sticky').getBoundingClientRect().height,css:getComputedStyle(e).height,position:getComputedStyle(e.querySelector('.tone-wipe__sticky')).position,svh:innerHeight})),
      headingDuration:document.querySelector('h2')&&getComputedStyle(document.querySelector('h2')).transitionDuration,
      titleInk:window.getComputedStyle(document.querySelector('h1')).fontSize,
      arrows:[...document.querySelectorAll('.project-card__meta i,.portfolio-foot i')].map(x=>x.textContent.trim()),
      menuScript:!!window.cosgralNavMenu
    }));
    console.log(JSON.stringify({report,errors},null,2));
    await page.screenshot({path:'/tmp/mobile-baseline-home.png',fullPage:false});
    await page.setViewportSize({width:393,height:852});
    await page.evaluate(()=>scrollTo(0,4560)); await page.waitForTimeout(600);
    await page.screenshot({path:'/tmp/mobile-baseline-transition.png'});
    await context.close();
  } finally { await browser.close(); }
})();
