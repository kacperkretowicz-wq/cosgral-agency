/**
 * Menu hamburger — animacja overlay + sześcian z linkami na ścianie.
 */
(function () {
  "use strict";

  var REDUCED = document.documentElement.classList.contains("reduce-motion");
  var nav = document.getElementById("site-nav");
  var toggle = document.getElementById("nav-toggle");
  var overlay = document.getElementById("nav-overlay");
  if (!nav || !toggle || !overlay) return;

  var links = overlay.querySelectorAll(".nav-overlay__list a");
  var stage = overlay.querySelector(".nav-overlay__stage");
  var backdrop = overlay.querySelector("[data-nav-backdrop], .nav-overlay__backdrop");
  var isOpen = false;
  var servicesExpanded = false;
  var menuTargetOpen = false;
  var menuDriveToken = 0;
  var syncRaf = null;
  var servicesLink = null;
  var servicesItem = null;
  var servicesSublist = null;
  var subLinks = [];

  var SERVICE_ITEMS = [
    { theme: "blue", i18n: "services.card1" },
    { theme: "purple", i18n: "services.card2" },
    { theme: "gold", i18n: "services.card3" },
    { theme: "orange", i18n: "services.card4" },
    { theme: "crimson", i18n: "services.card5" },
    { theme: "green", i18n: "services.card6" },
  ];

  function siteRoot() {
    var path = window.location.pathname || "";
    return path.indexOf("/uslugi/") !== -1 ? "../" : "";
  }

  function serviceHref(theme) {
    var pages = {
      blue: "tworzenie-stron-internetowych.html",
      purple: "projektowanie-aplikacji.html",
      gold: "pozycjonowanie-seo-geo.html",
      orange: "wdrazanie-automatyzacji.html",
      crimson: "systemy-crm.html",
      green: "grafika-i-montaz-wideo.html",
    };
    return siteRoot() + "uslugi/" + pages[theme];
  }

  function findServicesLink() {
    return Array.from(overlay.querySelectorAll(".nav-overlay__list a")).find(function (a) {
      if (a.getAttribute("data-i18n") === "nav.services") return true;
      if (a.hasAttribute("data-nav-services-toggle")) return true;
      var href = a.getAttribute("href") || "";
      return href === "#uslugi" || /#uslugi(?:$|[?#])/.test(href);
    });
  }

  function setupServicesSubmenu() {
    servicesLink = findServicesLink();
    if (!servicesLink) return;

    servicesItem = servicesLink.closest("li");
    if (!servicesItem) return;

    servicesItem.classList.add("nav-overlay__item--services");
    servicesLink.setAttribute("data-nav-services-toggle", "");
    servicesLink.setAttribute("data-no-transition", "");
    servicesLink.setAttribute("aria-haspopup", "true");
    servicesLink.setAttribute("aria-expanded", "false");

    servicesSublist = document.createElement("ul");
    servicesSublist.className = "nav-overlay__sublist";
    servicesSublist.setAttribute("aria-hidden", "true");

    SERVICE_ITEMS.forEach(function (item) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = serviceHref(item.theme);
      a.setAttribute("data-service-theme", item.theme);
      a.setAttribute("data-i18n", item.i18n);
      a.setAttribute("data-nav-services-sub", "");
      li.appendChild(a);
      servicesSublist.appendChild(li);
      subLinks.push(a);
    });

    servicesItem.appendChild(servicesSublist);
    refreshServiceSubLabels();
  }

  function refreshServiceSubLabels() {
    subLinks.forEach(function (a) {
      var key = a.getAttribute("data-i18n");
      var text = key && window.cosgralI18n?.t ? window.cosgralI18n.t(key) : a.textContent;
      a.textContent = text;
      a.href = serviceHref(a.getAttribute("data-service-theme"));
    });
  }

  function refreshMainNavLinks() {
    links = overlay.querySelectorAll(
      ".nav-overlay__list > li:not(.nav-overlay__item--services) > a, .nav-overlay__item--services > a[data-nav-services-toggle]"
    );
  }

  function setServicesExpanded(open, animate) {
    servicesExpanded = open;
    overlay.classList.toggle("is-services-expanded", open);
    document.body.classList.toggle("is-nav-services-expanded", open);
    if (servicesSublist) servicesSublist.setAttribute("aria-hidden", open ? "false" : "true");
    if (servicesLink) {
      servicesLink.setAttribute("aria-expanded", open ? "true" : "false");
      servicesLink.classList.toggle("is-services-active", open);
    }

    var otherItems = overlay.querySelectorAll(".nav-overlay__list > li:not(.nav-overlay__item--services)");
    if (window.gsap) {
      gsap.killTweensOf(otherItems);
      gsap.killTweensOf(subLinks);
    }
    if (REDUCED || !window.gsap || animate === false) {
      otherItems.forEach(function (item) { item.style.opacity = open ? "0" : "1"; item.style.transform = "none"; });
      subLinks.forEach(function (link) { link.style.opacity = open ? "1" : "0"; link.style.transform = "none"; });
      return;
    }
    if (open) {
      gsap.set(otherItems, { opacity: 0, y: -8 });
      gsap.set(subLinks, { opacity: 0, y: 10 });
      gsap.to(otherItems, {
        opacity: 0,
        y: -8,
        duration: 0.24,
        stagger: 0.018,
        ease: "power2.in",
        overwrite: true,
      });
      gsap.fromTo(
        subLinks,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.3,
          stagger: 0.04,
          delay: 0.1,
          ease: "power3.out",
          overwrite: true,
        }
      );
      if (backdrop) {
        gsap.to(backdrop, { opacity: 1, duration: 0.34, ease: "power2.out", overwrite: true });
      }
      return;
    }

    gsap.set(otherItems, { opacity: 0, y: -8 });
    gsap.to(subLinks, {
      opacity: 0,
      y: 8,
      duration: 0.16,
      stagger: { each: 0.02, from: "end" },
      ease: "power2.in",
      overwrite: true,
    });
    gsap.to(otherItems, {
      opacity: 1,
      y: 0,
      duration: 0.28,
      stagger: 0.02,
      delay: 0.06,
      ease: "power3.out",
      overwrite: true,
    });
  }

  function toggleServicesSubmenu() {
    setServicesExpanded(!servicesExpanded, true);
  }

  function collapseServicesSubmenu(instant) {
    if (!servicesExpanded) return;
    setServicesExpanded(false, instant === true ? false : true);
  }

  setupServicesSubmenu();
  refreshMainNavLinks();

  function syncCurrentPage() {
    var path = (location.pathname || "/").replace(/\/$/, "") || "/";
    var linksToCheck = Array.prototype.slice.call(overlay.querySelectorAll("a[href]"));
    linksToCheck.forEach(function (link) { link.removeAttribute("aria-current"); });
    var current = null, service = null;
    if (path.indexOf("/uslugi/") !== -1) {
      service = path.split("/").pop();
      current = servicesLink;
      subLinks.forEach(function (link) {
        if (new URL(link.href, location.href).pathname.replace(/\/$/, "").endsWith("/" + service)) link.setAttribute("aria-current", "page");
      });
    } else if (/(^|\/)portfolio(?:-[^/]+)?\.html$/.test(path)) {
      current = Array.prototype.find.call(linksToCheck, function (link) { return /portfolio\.html(?:$|#)/.test(link.getAttribute("href") || ""); });
    } else if (/(^|\/)o-nas\.html$/.test(path)) {
      current = Array.prototype.find.call(linksToCheck, function (link) { return /o-nas\.html$/.test(link.getAttribute("href") || ""); });
    } else if (path === "/" || /(^|\/)index\.html$/.test(path)) {
      // The menu scrolls without touching the hash, so read the section under the
      // middle of the screen instead of trusting a stale #hash.
      var section = (location.hash || "#top").slice(1);
      var mid = window.innerHeight / 2, best = null;
      ["top", "uslugi", "realizacje", "faq", "proces", "kontakt"].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        var r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom > 0) best = id;
      });
      if (best) section = best;
      current = Array.prototype.find.call(linksToCheck, function (link) {
        return (link.getAttribute("href") || "").replace(/^.*#/, "") === section;
      });
      if (!current) current = Array.prototype.find.call(linksToCheck, function (link) { return /#top$/.test(link.getAttribute("href") || ""); });
    }
    if (current) current.setAttribute("aria-current", "page");
  }
  syncCurrentPage();
  window.addEventListener("pageshow", syncCurrentPage);
  window.addEventListener("popstate", syncCurrentPage);
  window.addEventListener("hashchange", syncCurrentPage);
  window.addEventListener("cosgral:menu-state", function (e) { if (e.detail && e.detail.open) syncCurrentPage(); });

  var SECTION_INDEX = {
    top: 0,
    uslugi: 1,
    realizacje: 2,
    proces: 3,
    faq: 4,
    kontakt: 5,
  };

  function getLinkText(a) {
    var key = a.getAttribute("data-i18n");
    if (key && window.cosgralI18n && window.cosgralI18n.t) {
      var val = window.cosgralI18n.t(key);
      if (val) return val;
    }
    return (a.textContent || "").trim();
  }

  function prepareNavLabels() {
    links.forEach(function (a) {
      var text = getLinkText(a);
      a.textContent = "";
      var label = document.createElement("span");
      label.className = "nav-overlay__label";
      for (var i = 0; i < text.length; i++) {
        var ch = document.createElement("span");
        ch.className = "nav-overlay__char";
        ch.textContent = text.charAt(i) === " " ? "\u00a0" : text.charAt(i);
        label.appendChild(ch);
      }
      a.appendChild(label);
    });
  }

  function menuChars() {
    return overlay.querySelectorAll(".nav-overlay__char");
  }

  var lastProjection = "";
  function syncStageToCube() {
    if (!isOpen || !stage) return;

    var mobile = window.matchMedia("(max-width: 900px)").matches;
    /* Keep every category on the glass face, including the services submenu. */
    if (mobile && servicesExpanded && !window.cosgralCube) {
      var panelW = Math.min(window.innerWidth * 0.88, 320);
      var inset = Math.max(16, window.innerWidth * 0.06);
      stage.style.left = inset + "px";
      stage.style.top = "50%";
      stage.style.width = panelW + "px";
      stage.style.height = "auto";
      stage.style.minHeight = "0";
      stage.style.setProperty("--menu-face-size", "240px");
      stage.style.transform = "translateY(-50%)";
      syncRaf = window.requestAnimationFrame(syncStageToCube);
      return;
    }

    var rect =
      window.cosgralCube?.getMenuFaceAnchorRect?.() ||
      window.cosgralCube?.getMenuFaceRect?.();
    if (rect && rect.size > 40) {
      var face = Math.max(rect.size, 80);
      rect.x = Math.round(rect.x * 4) / 4;
      rect.y = Math.round(rect.y * 4) / 4;
      face = Math.round(face * 4) / 4;
      var reveal = Math.round((window.cosgralCube?.getMenuLabelReveal?.() ?? 1) * 1000) / 1000;
      var projection = rect.x + "|" + rect.y + "|" + face + "|" + reveal;
      if (projection === lastProjection) {
        syncRaf = window.requestAnimationFrame(syncStageToCube);
        return;
      }
      lastProjection = projection;
      stage.style.left = rect.x + "px";
      stage.style.top = rect.y + "px";
      stage.style.width = face + "px";
      stage.style.height = "auto";
      stage.style.minHeight = face + "px";
      stage.style.setProperty("--menu-face-size", face + "px");
      stage.style.setProperty("--projected-x", rect.x + "px");
      stage.style.setProperty("--projected-y", rect.y + "px");
      stage.style.setProperty("--projected-size", face + "px");
      stage.style.transform = "translate(-50%, -50%)";
      stage.style.opacity = String(reveal);
    } else {
      var fallback = Math.min(window.innerWidth * (mobile ? 0.86 : 0.72), mobile ? 340 : 360);
      stage.style.left = "50%";
      stage.style.top = "50%";
      stage.style.width = fallback + "px";
      stage.style.height = "auto";
      stage.style.minHeight = fallback + "px";
      stage.style.setProperty("--menu-face-size", fallback + "px");
      stage.style.transform = "translate(-50%, -50%)";
      stage.style.opacity = "1";
    }

    syncRaf = window.requestAnimationFrame(syncStageToCube);
  }

  function startStageSync() {
    // Project the navigation onto the cube face every frame.
    stopStageSync();
    lastProjection = "";
    if (!stage) return;
    stage.style.left = "50%";
    stage.style.top = "50%";
    stage.style.width = "min(84vw, 360px)";
    stage.style.height = "auto";
    stage.style.minHeight = "min(84vw, 360px)";
    stage.style.setProperty("--menu-face-size", "min(84vw, 360px)");
    stage.style.transform = "translate(-50%, -50%)";
    syncStageToCube();
  }

  function stopStageSync() {
    if (syncRaf) window.cancelAnimationFrame(syncRaf);
    syncRaf = null;
  }

  /* ---------- keyboard & screen-reader handling ----------
     Opened from the keyboard, focus moves to the first link; Tab stays inside
     the menu; the rest of the page is inert while it is open; closing returns
     focus to the toggle. Pointer/touch opens never draw a focus ring. */
  var keyboardOpen = false;
  var focusBeforeOpen = null;
  var inertNodes = [];
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " " || e.key === "Tab") keyboardOpen = true;
  }, true);
  document.addEventListener("pointerdown", function () { keyboardOpen = false; }, true);

  function menuFocusables() {
    var list = [toggle];
    overlay.querySelectorAll("a[href], button:not([disabled])").forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.width && r.height && getComputedStyle(el).visibility !== "hidden" && !el.closest("[aria-hidden='true']")) list.push(el);
    });
    return list;
  }

  function setPageInert(on) {
    if (on) {
      inertNodes = [];
      Array.prototype.forEach.call(document.body.children, function (el) {
        if (el === overlay || el === nav || el.contains(nav) || el.contains(overlay)) return;
        if (/^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(el.tagName) || el.hasAttribute("inert")) return;
        el.setAttribute("inert", "");
        inertNodes.push(el);
      });
    } else {
      inertNodes.forEach(function (el) { el.removeAttribute("inert"); });
      inertNodes = [];
    }
  }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Tab" || !isOpen) return;
    var items = menuFocusables();
    if (!items.length) return;
    var i = items.indexOf(document.activeElement);
    var next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === -1 || i === items.length - 1 ? 0 : i + 1);
    e.preventDefault();
    items[next].focus();
  });

  function syncMenuA11y(open) {
    setPageInert(open);
    if (open) {
      focusBeforeOpen = document.activeElement;
      if (keyboardOpen) {
        setTimeout(function () {
          if (!isOpen) return;
          var first = menuFocusables()[1];
          if (first) first.focus({ preventScroll: true });
        }, 60);
      }
    } else if (overlay.contains(document.activeElement) || document.activeElement === document.body) {
      var back = focusBeforeOpen && document.contains(focusBeforeOpen) && !overlay.contains(focusBeforeOpen) ? focusBeforeOpen : toggle;
      if (keyboardOpen || overlay.contains(document.activeElement)) back.focus({ preventScroll: true });
    }
  }

  function setOpenState(open) {
    var wasOpen = isOpen;
    isOpen = open;
    if (wasOpen !== open) syncMenuA11y(open);
    nav.classList.toggle("is-open", open);
    overlay.classList.toggle("is-open", open);
    overlay.setAttribute("aria-hidden", open ? "false" : "true");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("is-nav-menu-open", open);
    document.documentElement.classList.toggle("is-nav-menu-open", open);
    var scrolling = window.cosgralSmoothScroll?.lenis;
    if (scrolling) { if (open) scrolling.stop(); else scrolling.start(); }
    window.dispatchEvent(new CustomEvent("cosgral:menu-state", { detail: { open: open } }));
    if (open && backdrop && window.gsap) {
      gsap.set(backdrop, { opacity: 1 });
    }
    if (open) startStageSync();
    else {
      stopStageSync();
      overlay.classList.remove("is-services-expanded");
      document.body.classList.remove("is-nav-services-expanded");
      servicesExpanded = false;
      if (servicesLink) {
        servicesLink.classList.remove("is-services-active");
        servicesLink.setAttribute("aria-expanded", "false");
      }
      if (servicesSublist) servicesSublist.setAttribute("aria-hidden", "true");
    }
  }

  function bumpDriveToken() {
    menuDriveToken += 1;
    return menuDriveToken;
  }

  function linksDelayForBlend() {
    var openDur = window.cosgralCube?.getMenuOpenDuration?.() || 5.3;
    var fullDelay = window.cosgralCube?.getMenuLinksDelay?.() ?? openDur * 0.128;
    var blend = window.cosgralCube?.getMenuBlend?.() ?? 0;
    if (blend >= 0.98) return 0;
    var linksThreshold = fullDelay / openDur;
    if (blend >= linksThreshold) return 0;
    return Math.max(0, fullDelay - blend * openDur);
  }

  function animateLinksForOpen() {
    if (REDUCED || !window.gsap) return;
    var chars = menuChars();
    gsap.killTweensOf(links);
    gsap.killTweensOf(chars);
    gsap.set(chars, { opacity: 1, y: 0, clearProps: "filter,transform" });
    gsap.set(links, { clipPath: "inset(0 0% 0 0)" });
    gsap.fromTo(links, { opacity: 0, y: 8 }, {
      opacity: 1, y: 0, duration: 0.2, stagger: 0.018,
      ease: "power2.out", overwrite: true, clearProps: "transform",
    });
  }

  function bindLinkHover() {
    if (REDUCED) return;
    links.forEach(function (a) {
      a.addEventListener("mouseenter", function () {
        a.classList.add("is-hovered");
      });
      a.addEventListener("mouseleave", function () {
        a.classList.remove("is-hovered");
      });
      a.addEventListener("focus", function () {
        a.classList.add("is-hovered");
      });
      a.addEventListener("blur", function () {
        a.classList.remove("is-hovered");
      });
    });
    subLinks.forEach(function (a) {
      a.addEventListener("mouseenter", function () {
        a.classList.add("is-hovered");
      });
      a.addEventListener("mouseleave", function () {
        a.classList.remove("is-hovered");
      });
      a.addEventListener("focus", function () {
        a.classList.add("is-hovered");
      });
      a.addEventListener("blur", function () {
        a.classList.remove("is-hovered");
      });
    });
  }

  function animateLinksOut() {
    if (REDUCED || !window.gsap) return;
    var chars = menuChars();
    gsap.killTweensOf(links);
    gsap.killTweensOf(chars);
    links.forEach(function (a) {
      a.classList.remove("is-hovered");
    });
    gsap.to(chars, {
      opacity: 0,
      y: -8,
      duration: 0.14,
      stagger: { each: 0.004, from: "end" },
      ease: "power2.in",
      overwrite: true,
    });
    gsap.to(links, {
      clipPath: "inset(0 0 0 100%)",
      duration: 0.16,
      stagger: 0.02,
      ease: "power2.in",
      overwrite: true,
    });
  }

  function navigateTo(href) {
    if (!href || href === "#") return;

    if (href.charAt(0) === "#") {
      var id = href.slice(1);
      var idx = SECTION_INDEX[id];
      if (idx != null && window.cosgralSectionSnap) {
        if (window.cosgralSectionSnap.jumpTo) {
          window.cosgralSectionSnap.jumpTo(idx);
        } else if (window.cosgralSectionSnap.goTo) {
          window.cosgralSectionSnap.goTo(idx);
        }
        return;
      }
      var target = document.getElementById(id);
      if (target && window.cosgralSmoothScroll?.scrollTo) {
        window.cosgralSmoothScroll.scrollTo(target, { duration: 1.1, offset: -94 });
      } else if (target) {
        target.scrollIntoView({ behavior: "smooth" });
      }
      return;
    }

    var hashIdx = href.indexOf("#");
    if (hashIdx > 0) {
      var path = href.slice(0, hashIdx);
      var hash = href.slice(hashIdx);
      var id = hash.slice(1);
      var onHome =
        document.body.classList.contains("home-page") ||
        /(^|\/)index\.html?$/.test(window.location.pathname);
      var sameHomeTarget =
        onHome &&
        (!path || path === "index.html" || path === "./index.html" || path === "/" || path === ".");
      if (sameHomeTarget && SECTION_INDEX[id] != null && window.cosgralSectionSnap) {
        if (window.cosgralSectionSnap.jumpTo) {
          window.cosgralSectionSnap.jumpTo(SECTION_INDEX[id]);
        } else if (window.cosgralSectionSnap.goTo) {
          window.cosgralSectionSnap.goTo(SECTION_INDEX[id]);
        }
        return;
      }
    }

    if (window.cosgralPageTransition?.navigate) {
      window.cosgralPageTransition.navigate(href);
      return;
    }

    window.location.href = href;
  }

  function invokeCubeOpen() {
    if (window.cosgralCube && typeof window.cosgralCube.openMenu === "function") {
      return window.cosgralCube.openMenu();
    }
    return null;
  }

  function invokeCubeClose() {
    return window.cosgralCube?.closeMenu?.() || null;
  }

  function driveMenuOpen() {
    menuTargetOpen = true;
    bumpDriveToken();

    if (!isOpen) {
      prepareNavLabels();
      setOpenState(true);
    }

    if (backdrop && window.gsap) {
      gsap.killTweensOf(backdrop);
      gsap.to(backdrop, { opacity: 1, duration: 0.22, ease: "power2.out", overwrite: true });
    }

    animateLinksForOpen();

    var cubeTween = invokeCubeOpen();
    if (!cubeTween && !REDUCED) {
      window.addEventListener(
        "cosgral:cube-ready",
        function onCubeReady() {
          window.removeEventListener("cosgral:cube-ready", onCubeReady);
          if (!menuTargetOpen) return;
          invokeCubeOpen();
        },
        { once: true }
      );
    }
  }

  function driveMenuClose(onComplete) {
    menuTargetOpen = false;
    var token = bumpDriveToken();
    collapseServicesSubmenu(true);

    if (window.gsap) {
      gsap.killTweensOf(links);
      gsap.killTweensOf(menuChars());
    }

    animateLinksOut();
    if (backdrop && window.gsap && !REDUCED) {
      gsap.killTweensOf(backdrop);
      gsap.to(backdrop, { opacity: 0, duration: 0.26, ease: "power2.in", overwrite: true });
    }

    invokeCubeClose();
    var overlayDone = false;

    var finishOverlay = function () {
      if (overlayDone) return;
      overlayDone = true;
      document.body.classList.remove("is-cube-menu-front", "is-cube-menu-passing");
    };

    var finishAll = function () {
      if (token !== menuDriveToken) return;
      if (menuTargetOpen) return;
      finishOverlay();
      setOpenState(false);
      if (onComplete) onComplete();
    };

    // Never hold links or navigation hostage to the cube's multi-second tween.
    window.setTimeout(finishAll, REDUCED ? 0 : 220);
  }

  function openNav() {
    driveMenuOpen();
  }

  function closeNav(onComplete) {
    if (!isOpen && !menuTargetOpen) {
      if (onComplete) onComplete();
      return;
    }
    driveMenuClose(onComplete);
  }

  toggle.addEventListener("click", function (e) {
    e.stopPropagation();
    menuTargetOpen ? driveMenuClose() : driveMenuOpen();
  });

  links.forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (a.hasAttribute("data-nav-services-toggle")) {
        e.preventDefault();
        e.stopPropagation();
        toggleServicesSubmenu();
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      var href = a.getAttribute("href");
      collapseServicesSubmenu(true);
      closeNav(function () {
        navigateTo(href);
      });
    });
  });

  subLinks.forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var theme = a.getAttribute("data-service-theme");
      collapseServicesSubmenu(true);
      closeNav(function () {
        if (window.cosgralPageTransition?.navigateService) {
          window.cosgralPageTransition.navigateService(theme);
          return;
        }
        navigateTo(a.getAttribute("href"));
      });
    });
  });

  if (backdrop) {
    backdrop.addEventListener("click", function () {
      closeNav();
    });
  }

  overlay.addEventListener("click", function (e) {
    if (!isOpen) return;
    if (toggle.contains(e.target)) return;
    if (stage && stage.contains(e.target)) return;
    closeNav();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen) {
      if (servicesExpanded) {
        collapseServicesSubmenu();
        return;
      }
      closeNav();
    }
  });

  window.addEventListener("cosgral:langchange", function () {
    refreshServiceSubLabels();
    if (!isOpen) return;
    prepareNavLabels();
    if (!REDUCED && window.gsap) {
      gsap.set(menuChars(), { opacity: 1, y: 0, rotateX: 0, filter: "none" });
      gsap.set(links, { opacity: 1, clipPath: "inset(0 0% 0 0)" });
      if (servicesExpanded) {
        gsap.set(subLinks, { opacity: 1, y: 0 });
      }
    }
  });

  document.querySelectorAll("a.site-nav__logo").forEach(function (logo) {
    logo.addEventListener("click", function (e) {
      if (!document.body.classList.contains("home-page")) return;
      e.preventDefault();
      if (isOpen) closeNav();
      if (window.cosgralSectionSnap?.jumpTo) {
        window.cosgralSectionSnap.jumpTo(0);
        return;
      }
      if (window.cosgralSmoothScroll?.scrollTo) {
        window.cosgralSmoothScroll.scrollTo(0, { duration: 0.8 });
        return;
      }
      var top = document.getElementById("top");
      if (top) top.scrollIntoView({ behavior: "smooth" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  window.cosgralNavMenu = { open: openNav, close: closeNav, isOpen: function () { return isOpen; } };
  bindLinkHover();
})();
