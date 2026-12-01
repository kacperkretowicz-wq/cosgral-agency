const { chromium, webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const OUT='/workspace/cosgral-mobile-2026-12-01/screens';
(async()=>{
 const browser=await webkit.launch({headless:true});
 try{
  const context=await browser.newContext({...devices['iPhone 14 Pro'],viewport:{width:393,height:852},reducedMotion:'no-preference'});
  const page=await context.newPage(); page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8731/',{waitUntil:'domcontentloaded'});await page.waitForTimeout(5000);
  for(const height of [852,760]){
   await page.setViewportSize({width:393,height});await page.waitForTimeout(250);
   const sections=await page.locator('[data-tone-wipe]').count();assert.equal(sections,2);
   for(let index=0;index<sections;index++){
    const info=await page.locator('[data-tone-wipe]').nth(index).evaluate(el=>({top:el.getBoundingClientRect().top+scrollY,height:el.offsetHeight,static:el.classList.contains('is-static')}));
    assert.equal(info.static,false,`transition ${index} rendered in static fallback`);
    const vh=await page.evaluate(()=>innerHeight);const start=Math.max(0,Math.ceil(info.top/60)*60),end=Math.floor((info.top+info.height-vh)/60)*60;
    for(let y=start;y<=end;y+=60){
     await page.evaluate(y=>scrollTo(0,y),y);await page.waitForTimeout(100);
     const state=await page.locator('[data-tone-wipe]').nth(index).evaluate(el=>{
      const stage=el.querySelector('.tone-wipe__sticky'),surface=el.querySelector('.tone-wipe__surface'),canvas=el.querySelector('canvas');
      const sr=stage.getBoundingClientRect(),r=surface.getBoundingClientRect(),cs=getComputedStyle(surface);
      const copy=el.querySelector('.tone-wipe__copy');
      const text=[...copy.querySelectorAll('h2,p')].find(node=>node.textContent.trim().length>0);
      const tr=text?.getBoundingClientRect(),opacity=Number.parseFloat(getComputedStyle(copy).opacity)||0;
      const visible=tr?Math.max(0,Math.min(innerHeight,tr.bottom)-Math.max(0,tr.top)):0;
      return {stage:{top:sr.top,bottom:sr.bottom,height:sr.height},surface:{top:r.top,bottom:r.bottom,bg:cs.backgroundColor},hidden:!canvas||canvas.hidden,viewport:innerHeight,text:text?.textContent.trim(),textOpacity:opacity,textHeight:tr?.height||0,textVisible:visible};
     });
     assert.ok(state.stage.top<=1&&state.stage.bottom>=state.viewport-1,`sticky frame uncovered viewport ${index} at scroll ${y}: ${JSON.stringify(state)}`);
     assert.notEqual(state.surface.bg,'rgba(0, 0, 0, 0)',`transparent transition base ${index} at ${y}`);
     assert.ok(state.text&&state.textOpacity>=.3&&state.textHeight>0&&state.textVisible/state.textHeight>=.3,`wipe ${index} has no real text visible at ${y}: ${JSON.stringify(state)}`);
     const png=(await page.screenshot()).toString('base64');
     const pixels=await page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      const sample=(x,y)=>Array.from(ctx.getImageData(Math.max(0,Math.min(c.width-1,x)),Math.max(0,Math.min(c.height-1,y)),1,1).data).slice(0,3);
      const h=c.height,w=c.width;const colors=[[.1,.2],[.5,.2],[.9,.2],[.1,.5],[.5,.5],[.9,.5],[.1,.8],[.5,.8],[.9,.8]].map(([x,y])=>sample(Math.round(w*x),Math.round(h*y)));
      const mean=a=>a.reduce((n,v)=>n+v,0)/a.length;const row=y=>mean(Array.from({length:Math.min(w,80)},(_,i)=>mean(sample(Math.round(i*(w-1)/79),y))));
      return {colors,rowBottom:row(h-1),rowAbove:row(Math.max(0,h-41)),height:h};
     },png);
     const means=pixels.colors.map(c=>c.reduce((a,b)=>a+b,0)/3),spread=Math.max(...means)-Math.min(...means);
     const t=(y-info.top)/Math.max(1,info.height-state.viewport);if(index===0&&!state.hidden&&t>.46&&t<.56)assert.ok(spread>12,`transition is almost uniform at ${y} (${spread})`);
     assert.ok(Math.abs(pixels.rowBottom-pixels.rowAbove)<60,`abrupt black strip at bottom at ${y}`);
     if(y===start+Math.round((end-start)/2/60)*60)await page.screenshot({path:`${OUT}/after-iphone14-${height}-transition-${index}.png`});
    }
    // The reported Safari route used coarse 380px jumps and waited through the toolbar repaint.
    for(let y=start;y<=end;y+=380){
     await page.evaluate(y=>scrollTo(0,y),y);await page.waitForTimeout(700);
     const visible=await page.locator('[data-tone-wipe]').nth(index).evaluate(el=>{
      const copy=el.querySelector('.tone-wipe__copy'),text=[...copy.querySelectorAll('h2,p')].find(node=>node.textContent.trim());
      const r=text?.getBoundingClientRect(),op=Number.parseFloat(getComputedStyle(copy).opacity)||0;
      return !!(r&&op>=.3&&r.height>0&&Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top))/r.height>=.3);
     });
     assert.ok(visible,`380px sweep lost real copy in transition ${index} at ${y}`);
     await page.screenshot({path:`${OUT}/after-tone-sweep-${height}-${index}-${y}.png`});
    }
    // Change toolbar viewport height while the wipe is pinned, and verify it reflows in place.
    const mid=Math.round((start+end)/120)*60;await page.evaluate(y=>scrollTo(0,y),mid);await page.waitForTimeout(120);
    await page.setViewportSize({width:393,height:height===852?760:852});await page.waitForTimeout(400);
    const resized=await page.locator('[data-tone-wipe]').nth(index).evaluate(el=>({stage:el.querySelector('.tone-wipe__sticky').getBoundingClientRect(),h:innerHeight,svh:getComputedStyle(document.documentElement).getPropertyValue('--stable-vh')}));
    assert.ok(resized.stage.top<=1&&resized.stage.bottom>=resized.h-1,`sticky frame did not resize mid-scroll: ${JSON.stringify(resized)}`);
   }
  }
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(250);
  await page.screenshot({path:`${OUT}/after-iphone14-home.png`});
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert.equal(overflow,false,'homepage has horizontal overflow');
  assert.deepEqual(errors,[],'page errors found');
  console.log('PASS tone scroll, 60px steps, 852/760 and mid-scroll viewport resize; no errors or horizontal overflow');
  await context.close();
 }finally{await browser.close();}
})();
