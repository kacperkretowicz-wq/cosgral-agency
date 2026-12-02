/**
 * Mega menu cube for every page except the homepage.
 * The homepage drives its menu with the hero glass cube (home-hero-3d.js).
 * Here the same glass model, glass look and menu choreography are mounted on
 * their own. When a page cube is visible, the flight begins at its last drawn
 * pose and returns there on close. Otherwise it starts hidden in the logo.
 * home-nav-menu.js projects the links onto the moving face.
 */
import * as THREE from './vendor/three-0.170.0.module.min.js';
import { installGlassCube } from './cosgral-glass-cube.js?v=20261019editorial14';

(function () {
  const root = document.documentElement;
  if (document.getElementById('hero-3d')) return; /* homepage has its own */
  const HALF = 1.35;
  const glassLook = {glass:{iridescence:0.12,dispersion:0.25,edgeGlow:0.12,envMapIntensity:1.15,farSideDim:0.38,thickness:0.7},env:{power:1.5,sheen:0.4}};
  const clamp = THREE.MathUtils.clamp;
  const smooth = (a,b,x) => {const p=clamp((x-a)/(b-a),0,1);return p*p*(3-2*p);};
  const reduced = root.classList.contains('reduce-motion') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let menuBlend=0,menuTarget=0,menuChangedAt=0,effectPauseUntil=0,closeStartBlend=1;
  const MENU_OPEN_DELAY=0.28,MENU_OPEN_DUR=1.85,MENU_CLOSE_DUR=1.0;
  let glass=null,renderer=null,started=false,failed=false;
  let pageFlight=null,flightSource=null,restingView=null,preparedFlight=null,openStartBlend=0;

  // Keep the published choreography independent of rendering frame rate.
  function menuProgressAt(now){
    const time=Math.max(0,(now-menuChangedAt)/1000);
    if(menuTarget){
      const delay=openStartBlend>0.02?0:MENU_OPEN_DELAY;
      const span=Math.max(0.001,MENU_OPEN_DUR*(1-openStartBlend));
      return Math.min(1,openStartBlend+(1-openStartBlend)*clamp((time-delay)/span,0,1));
    }
    const span=Math.max(0.001,MENU_CLOSE_DUR*closeStartBlend);
    const blend=closeStartBlend*(1-clamp(time/span,0,1));
    return blend<0.0001?0:blend;
  }

  /* ——— Public API (same shape as the homepage cube's) ——— */
  let legacy = null;
  const own = {
    introDone:()=>true,forceIntro:()=>{},getMenuBlend:()=>menuBlend,
    getMenuFaceRect:()=>faceRect(),getMenuFaceAnchorRect:()=>null,
    getMenuOpenDuration:()=>MENU_OPEN_DELAY+MENU_OPEN_DUR,getMenuCloseDuration:()=>MENU_CLOSE_DUR,getMenuLinksDelay:()=>MENU_OPEN_DELAY+MENU_OPEN_DUR*0.25,
    getMenuLabelReveal:()=>smooth(0.25,0.78,menuBlend),getMenuLabelReadability:()=>smooth(0.25,0.78,menuBlend),
    getMenuCubeDimMul:()=>1,isSideEntry:()=>true,
    setPageMenuFlight(source){pageFlight=source;},
    preparePageMenuFlight(){
      const source=pageFlight||legacy;
      const view=source?.getMenuFlightPose?.();
      preparedFlight=view?{source,view}:null;
    },
    openMenu(){
      if(menuTarget||reduced)return api;
      resize();
      captureMenuPose();
      menuTarget=1;menuChangedAt=performance.now();effectPauseUntil=flightSource?0:menuChangedAt+100;lastRenderAt=0;
      if(!flightSource?.render)start();
      if(renderer&&flightSource&&!flightSource.render)setTileSize(true);
      wake();
      return api;
    },
    closeMenu(){
      if(!menuTarget)return api;
      captureClosePose();closeStartBlend=Math.max(0.001,menuBlend);menuTarget=0;menuChangedAt=performance.now();
      effectPauseUntil=flightSource?0:menuChangedAt+40;
      wake();
      return api;
    }
  };
  const api = new Proxy(own, {
    get(t,k){
      if (k in t) return t[k];
      const v = legacy ? legacy[k] : undefined;
      return typeof v === 'function' ? v.bind(legacy) : v;
    },
    has(t,k){return k in t || !!(legacy && k in legacy);}
  });
  const previous = window.cosgralCube;
  if (previous && previous !== api) legacy = previous;
  Object.defineProperty(window, 'cosgralCube', {
    configurable: true,
    get(){return api;},
    set(v){if (v && v !== api) legacy = v;}
  });

  /* Pages without lenis still must not scroll under the open menu. */
  window.addEventListener('cosgral:menu-state', function (e) {
    const open = !!(e.detail && e.detail.open);
    root.classList.toggle('is-scroll-locked', open);
    document.body.classList.toggle('is-scroll-locked', open);
  });
  window.addEventListener('wheel', function (e) {
    if (root.classList.contains('is-nav-menu-open')) e.stopImmediatePropagation();
  }, {capture:true,passive:true});

  /* ——— Scene, built on first use or when the browser is idle ——— */
  const portal = document.createElement('div');
  portal.className = 'cosgral-menu-cube';
  portal.setAttribute('aria-hidden','true');
  const canvas = document.createElement('canvas');
  canvas.className = 'cosgral-menu-cube__canvas';
  portal.appendChild(canvas);
  (document.body || root).appendChild(portal);

  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(42,1,0.1,100);camera.position.set(0,0,5.4);
  const fullCamera=camera.clone();fullCamera.updateMatrixWorld(true);
  const group=new THREE.Group();scene.add(group);group.visible=false;
  const pose={position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),scale:1};
  const menuFrom={position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),scale:1};
  const closeFrom={position:new THREE.Vector3(),quaternion:new THREE.Quaternion(),scale:1};
  const targetQ=new THREE.Quaternion(),menuQ=new THREE.Quaternion(),euler=new THREE.Euler(),v=new THREE.Vector3();
  const corners=Array.from({length:4},()=>new THREE.Vector3());
  let width=1,height=1,mobile=false;
  let tileWidth=0,tileHeight=0,tileMode=false,pixelRatio=1,resizeQueued=false;
  let lastCropX=NaN,lastCropY=NaN,lastTime=0,lastRenderAt=0,contextLost=false,rafId=0;
  let logoRect=null,warmTimer=0;
  function measureLogo(){const logo=document.querySelector('.site-nav__logo-img');logoRect=logo?logo.getBoundingClientRect():null;}

  function worldHeight(z){return 2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*(camera.position.z-z);}
  function screenPosition(x,y,z,target){const h=worldHeight(z);return target.set((x/width-0.5)*h*camera.aspect,(0.5-y/height)*h,z);}
  function screenScale(px,z){return px/height*worldHeight(z)/(2*HALF);}
  function menuSize(){return Math.min(width*(mobile?0.72:0.54),height*0.55);}
  /* Resting place: the cube logo in the navigation (homepage: 6% / 7%, 54px). */
  function logoPose(out){
    const r=logoRect;
    if(r&&r.width>4&&r.bottom>0){screenPosition(r.left+r.width/2,r.top+r.height/2,0.36,out.position);out.scale=screenScale(Math.max(36,r.width*1.12),0.36);}
    else{screenPosition(width*0.06,height*0.07,0.36,out.position);out.scale=screenScale(54,0.36);}
    out.quaternion.setFromEuler(euler.set(0.15+Math.PI*0.12,-0.18+Math.PI*0.34,0));
    return out;
  }
  function captureMenuPose(){
    measureLogo();
    openStartBlend=menuBlend;
    const prepared=preparedFlight;
    preparedFlight=null;
    if(group.visible){
      menuFrom.position.copy(group.position);menuFrom.quaternion.copy(group.quaternion);menuFrom.scale=group.scale.x;
      return;
    }
    if(flightSource){
      restingPose(menuFrom);
    }else if(prepared&&(!failed||prepared.source.render)){
      flightSource=prepared.source;restingView=prepared.view;
      flightSource.setMenuFlightActive(true);
      restingPose(menuFrom);
    }else{
      logoPose(menuFrom);
    }
    group.quaternion.copy(menuFrom.quaternion);
  }
  function restingPose(out){
    if(!restingView)return logoPose(out);
    const {x,y,z,scale,quaternion}=restingView;
    screenPosition(x*width,y*height,z,out.position);
    out.scale=scale;
    out.quaternion.copy(quaternion);
    return out;
  }
  function captureClosePose(){
    closeFrom.position.copy(group.position);closeFrom.quaternion.copy(group.quaternion);closeFrom.scale=group.scale.x;
  }
  function faceRect(){
    if(menuBlend<0.035||!group.visible)return null;
    const inset=HALF*0.86;
    corners[0].set(inset,inset,HALF);corners[1].set(-inset,inset,HALF);
    corners[2].set(inset,-inset,HALF);corners[3].set(-inset,-inset,HALF);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    group.updateMatrixWorld(true);
    for(const corner of corners){
      v.copy(corner);group.localToWorld(v);v.project(fullCamera);
      const x=(v.x*0.5+0.5)*width,y=(-v.y*0.5+0.5)*height;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return{x:(left+right)/2,y:(top+bottom)/2,size:Math.min(right-left,bottom-top)};
  }
  function resize(){
    resizeQueued=false;
    const nextWidth=Math.max(1,window.innerWidth),nextHeight=Math.max(1,window.innerHeight);
    const nextRatio=window.devicePixelRatio||1;
    if(nextWidth===width&&nextHeight===height&&nextRatio===resize.deviceRatio)return;
    width=nextWidth;height=nextHeight;resize.deviceRatio=nextRatio;mobile=width<=900;
    measureLogo();
    fullCamera.aspect=width/height;fullCamera.updateProjectionMatrix();fullCamera.updateMatrixWorld(true);
    camera.aspect=width/height;camera.clearViewOffset();camera.updateProjectionMatrix();
    const limit=mobile?2560:4096;
    pixelRatio=Math.max(1,Math.min(2,limit/Math.max(width,height)));
    if(renderer){
      renderer.setPixelRatio(pixelRatio);
      tileWidth=0;tileHeight=0;setTileSize(menuTarget>0||menuBlend>0.001);
    }
    lastCropX=NaN;lastCropY=NaN;
  }
  function queueResize(){if(!resizeQueued){resizeQueued=true;requestAnimationFrame(resize);}}
  function setTileSize(menu){
    tileMode=menu;
    const size=menu?menuSize()*1.45+40:120;
    const tw=Math.min(width,Math.ceil(size/64)*64),th=Math.min(height,Math.ceil(size/64)*64);
    if(tw===tileWidth&&th===tileHeight)return;
    tileWidth=tw;tileHeight=th;renderer.setSize(tw,th,false);
    canvas.style.width=tw+'px';canvas.style.height=th+'px';
    lastCropX=NaN;lastCropY=NaN;
  }
  function updateCrop(now){
    const wantsMenu=menuTarget>0||menuBlend>0.001;
    if(tileMode!==wantsMenu&&(!wantsMenu||now-menuChangedAt>120))setTileSize(wantsMenu);
    v.copy(group.position).project(fullCamera);
    const x=Math.round(((v.x*0.5+0.5)*width-tileWidth/2)*2)/2;
    const y=Math.round(((-v.y*0.5+0.5)*height-tileHeight/2)*2)/2;
    if(x===lastCropX&&y===lastCropY&&camera.view?.enabled)return;
    lastCropX=x;lastCropY=y;
    canvas.style.transform='translate3d('+x+'px,'+y+'px,0)';
    camera.setViewOffset(width,height,x,y,tileWidth,tileHeight);
  }

  async function start(){
    if(started||failed||reduced)return;
    clearTimeout(warmTimer);
    started=true;
    try{
      renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
    }catch(error){useFallback();console.warn('COSGRAL: WebGL unavailable',error);return;}
    renderer.setClearColor(0x000000,0);
    renderer.toneMapping=THREE.NeutralToneMapping;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMappingExposure=1;
    resize.deviceRatio=0;resize();
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;cancelAnimationFrame(rafId);rafId=0;});
    canvas.addEventListener('webglcontextrestored',async()=>{
      try{
        const prev=glass;glass=await installGlassCube(THREE,renderer,scene,group,HALF,glassLook);
        if(prev){group.remove(prev);scene.remove(prev.userData.transmissionBackdrop);prev.geometry.dispose();prev.material.dispose();prev.userData.environmentTarget?.dispose();}
        tileWidth=0;resize.deviceRatio=0;queueResize();contextLost=false;wake();
      }catch(error){useFallback();console.warn('COSGRAL: glass recovery failed',error);}
    });
    try{
      glass=await installGlassCube(THREE,renderer,scene,group,HALF,glassLook);
      portal.classList.add('has-glass-model');
    }catch(error){
      useFallback();console.error('COSGRAL glass model could not load',error);return;
    }
    wake();
  }
  function releasePageFlight(){
    flightSource?.setMenuFlightActive(false);
    flightSource=restingView=null;
  }
  function useFallback(){
    failed=true;
    portal.classList.add('has-cube-fallback');
    if(!flightSource?.render)releasePageFlight();
  }

  /* perf: the loop sleeps while the menu is closed and the cube hidden; open/close wakes it. */
  function wake(){if(!rafId&&(flightSource?.render||(glass&&!contextLost))&&!document.hidden){lastTime=0;rafId=requestAnimationFrame(frame);}}
  function frame(now){
    rafId=0;
    if(document.hidden||(contextLost&&!flightSource?.render))return;
    rafId=requestAnimationFrame(frame);
    const dt=Math.min(0.05,Math.max(0.001,(now-(lastTime||now-16.7))/1000));lastTime=now;
    menuBlend=menuProgressAt(now);
    const idle=menuTarget===0&&menuBlend===0;
    if(idle){
      group.visible=false;
      portal.classList.remove('is-active');
      canvas.style.visibility='hidden';
      releasePageFlight();
      cancelAnimationFrame(rafId);rafId=0;
      return;
    }
    portal.classList.toggle('is-active',!flightSource?.render);
    const time=now/1000;restingPose(pose);
    if(menuBlend>0){
      const mb=smooth(0,1,menuBlend);screenPosition(width*0.5,height*0.49,0.36,v);
      const breathing=reduced?0:Math.sin(time*0.65);
      v.y+=breathing*0.020;
      menuQ.setFromEuler(euler.set(Math.sin(time*0.41)*0.012,Math.sin(time*0.35)*0.024,Math.sin(time*0.30)*0.009));
      if(menuTarget){
        const travel=openStartBlend?smooth(openStartBlend,1,menuBlend):mb;
        group.position.copy(menuFrom.position).lerp(v,travel);targetQ.copy(menuFrom.quaternion).slerp(menuQ,travel);
        group.scale.setScalar(THREE.MathUtils.lerp(menuFrom.scale,screenScale(menuSize(),0.36)*(1+breathing*0.008),travel));
      }else{
        const close=smooth(0,1,menuBlend/closeStartBlend);
        group.position.copy(pose.position).lerp(closeFrom.position,close);
        targetQ.copy(pose.quaternion).slerp(closeFrom.quaternion,close);
        group.scale.setScalar(THREE.MathUtils.lerp(pose.scale,closeFrom.scale,close));
      }
    }else{
      group.position.copy(pose.position);targetQ.copy(pose.quaternion);group.scale.setScalar(pose.scale);
    }
    if(flightSource)group.quaternion.copy(targetQ);
    else group.quaternion.slerp(targetQ,1-Math.exp(-dt*24));
    group.updateMatrixWorld(true);
    const opacity=restingView?THREE.MathUtils.lerp(restingView.opacity,1,smooth(0,0.75,menuBlend)):smooth(0,0.2,menuBlend);
    group.visible=opacity>0.008;
    const activeMotion=Math.abs(menuTarget-menuBlend)>0.001;
    if(flightSource?.render){
      if(now-lastRenderAt>=(activeMotion?14:42)){
        lastRenderAt=now;
        group.visible=flightSource.render(group,opacity)!==false;
      }
      return;
    }
    glass.material.opacity=opacity;
    glass.material.depthWrite=glass.material.opacity>0.995;
    glass.visible=glass.material.opacity>0.008;group.visible=glass.visible;
    glass.userData.transmissionBackdrop.visible=group.visible;
    if(!group.visible){canvas.style.visibility='hidden';return;}
    if(now<effectPauseUntil)return;
    if(now-lastRenderAt<(activeMotion?14:42))return;
    lastRenderAt=now;
    updateCrop(now);canvas.style.visibility='visible';renderer.render(scene,camera);
  }

  window.addEventListener('resize',queueResize,{passive:true});
  window.visualViewport?.addEventListener('resize',queueResize,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(rafId);rafId=0;}else wake();});
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(rafId);rafId=0;});
  window.addEventListener('pageshow',wake);
  // Pointer or keyboard intent prepares MENU immediately; automatic warmup
  // waits for the visible page's first work rather than sharing its startup.
  const intent=()=>{if(!pageFlight?.getMenuFlightPose())start();};
  const control=document.querySelector('.site-nav__toggle');
  control?.addEventListener('pointerenter',intent,{once:true});
  control?.addEventListener('focus',intent,{once:true});
  const warm=()=>{warmTimer=setTimeout(()=>{const idle=window.requestIdleCallback||((f)=>setTimeout(f,600));idle(()=>{if(!document.hidden)intent();},{timeout:2500});},1500);};
  if(document.readyState==='complete')warm();else window.addEventListener('load',warm,{once:true});
  window.dispatchEvent(new CustomEvent('cosgral:cube-ready'));
})();
