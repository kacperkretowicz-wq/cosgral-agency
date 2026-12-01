const { webkit, devices } = require('playwright');
const assert = require('node:assert/strict');
const BASE='http://127.0.0.1:8731/';
(async()=>{
 const browser=await webkit.launch({headless:true});
 try{
  for(const width of [375,393,430]){
   const context=await browser.newContext({...devices['iPhone 14 Pro'],viewport:{width,height:852}});
   const page=await context.newPage();page.setDefaultTimeout(15000);
   await page.goto(BASE+'portfolio.html',{waitUntil:'domcontentloaded'});await page.waitForTimeout(1800);
   const consent=page.locator('.cookie-banner__btn--reject');if(await consent.count())await consent.click();
   const chapters=page.locator('.portfolio-chapter');
   const count=await chapters.count();assert.equal(count,4);
   for(let i=0;i<count;i++){
    await page.locator('.portfolio-chapters__dot').nth(i).dispatchEvent('click');
    await page.waitForFunction(i=>document.querySelectorAll('.portfolio-chapter.is-active')[0]?.dataset.theme===['web','systems','video','graphics'][i],i,{timeout:15000});
    await page.waitForFunction(i=>Math.abs(document.querySelectorAll('.portfolio-chapter')[i].getBoundingClientRect().left)<1,i,{timeout:15000});
    await page.waitForTimeout(1800);
    const report=await chapters.nth(i).evaluate(el=>{
     const copy=el.querySelector('.portfolio-chapter__copy').getBoundingClientRect();
     const title=el.querySelector('.portfolio-chapter__title');
     const titleRect=title.getBoundingClientRect(), titleStyle=getComputedStyle(title);
     const root=el.querySelector('.portfolio-chapter__bg');
     const selectors='.chapter-lux__shot,.sys-fan__card,.chapter-show__stage > *,#reels-tiles > *, .reels-tiles > *, .portfolio-tile__tile';
     const tiles=[...root.querySelectorAll(selectors)].map(t=>({name:t.className.baseVal||t.className||t.tagName,r:t.getBoundingClientRect()})).filter(t=>t.r.width>1&&t.r.height>1);
     const header=document.querySelector('.site-nav').getBoundingClientRect();
     const hit=el.querySelector('.portfolio-chapter__hit').getBoundingClientRect();
     return {id:el.id,title:{text:title.textContent.trim(),opacity:Number.parseFloat(titleStyle.opacity),x:titleRect.x,y:titleRect.y,w:titleRect.width,h:titleRect.height},copy:{x:copy.x,y:copy.y,w:copy.width,h:copy.height},tiles:tiles.map(t=>({name:String(t.name),x:t.r.x,y:t.r.y,w:t.r.width,h:t.r.height})),header:{bottom:header.bottom},hit:{x:hit.x,y:hit.y,w:hit.width,h:hit.height}};
    });
    assert.ok(report.title.text&&report.title.opacity>0&&report.title.y<852&&report.title.y+report.title.h>0,`${width}/${report.id}: title is not visible (${JSON.stringify(report.title)})`);
    for(const t of report.tiles){
     const overlap=Math.max(0,Math.min(report.copy.x+report.copy.w,t.x+t.w)-Math.max(report.copy.x,t.x))*Math.max(0,Math.min(report.copy.y+report.copy.h,t.y+t.h)-Math.max(report.copy.y,t.y));
     assert.equal(overlap,0,`${width}/${report.id}: ${t.name} covers chapter copy (${JSON.stringify(report)})`);
    }
    assert.ok(report.copy.y>report.header.bottom,`${width}/${report.id}: copy collides with header`);
    assert.ok(report.hit.y>report.copy.y+report.copy.h,`${width}/${report.id}: hit control collides with copy (${JSON.stringify(report)})`);
    if(width===393)await page.screenshot({path:`/workspace/cosgral-mobile-2026-12-01/screens/after-portfolio-${report.id}.png`});
   }
   await context.close();
  }
  console.log('PASS portfolio mobile chapter hierarchy: 375, 393 and 430px; all four chapters');
 }finally{await browser.close();}
})();
