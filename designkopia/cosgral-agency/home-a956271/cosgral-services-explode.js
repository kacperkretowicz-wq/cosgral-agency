/**
 * The service tiles fan outward above and below a dedicated description area.
 */
(function () {
  "use strict";

  var grid = document.querySelector(".services-art-grid");
  if (!grid) return;

  var tiles = Array.prototype.slice.call(grid.querySelectorAll(".art-tile"));
  if (tiles.length < 2) return;

  var SCALE = 0.52;
  var active = null;

  var desc = document.createElement("div");
  desc.id = "services-explode-description";
  desc.className = "services-explode__desc";
  desc.setAttribute("aria-live", "polite");
  desc.setAttribute("aria-hidden", "true");
  desc.inert = true;
  desc.innerHTML =
    '<div class="services-explode__desc-inner" tabindex="-1">' +
    '<button type="button" class="services-explode__close" aria-label="Zamknij opis usługi">×</button>' +
    '<span class="micro services-explode__tag" data-role="tag"></span>' +
    '<h3 class="services-explode__title" data-role="title"></h3>' +
    '<p class="services-explode__lead" data-role="lead"></p>' +
    '<ul class="services-explode__list" data-role="list"></ul>' +
    '<p class="services-explode__effect" data-role="effect"></p>' +
    '<a class="services-explode__cta" href="#kontakt" data-role="cta"></a>' +
    "</div>";
  grid.appendChild(desc);
  var inner = desc.firstElementChild;
  var closeButton = inner.querySelector("button");

  var slot = {
    tag: desc.querySelector('[data-role="tag"]'),
    title: desc.querySelector('[data-role="title"]'),
    lead: desc.querySelector('[data-role="lead"]'),
    list: desc.querySelector('[data-role="list"]'),
    effect: desc.querySelector('[data-role="effect"]'),
    cta: desc.querySelector('[data-role="cta"]')
  };

  function t(key) {
    var i18n = window.cosgralI18n;
    return (i18n && i18n.t("services." + key)) || null;
  }

  function renderDesc(tile) {
    var n = tiles.indexOf(tile) + 1;
    var titleEl = tile.querySelector(".art-tile__label span");
    var tagEl = tile.querySelector(".art-tile__top span:last-child");

    slot.tag.textContent = tagEl ? tagEl.textContent : "";
    slot.title.textContent = titleEl ? titleEl.textContent : "";
    slot.lead.textContent = t("card" + n + "_desc") || "";
    slot.effect.textContent = t("card" + n + "_effect") || "";
    slot.cta.textContent = t("explode_cta") || "Kontakt";
    closeButton.setAttribute("aria-label", window.cosgralI18n?.getLang() === "en"
      ? "Close service description" : "Zamknij opis usługi");

    slot.list.textContent = "";
    var items = t("card" + n + "_items");
    if (Array.isArray(items)) {
      items.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = item;
        slot.list.appendChild(li);
      });
    }
  }

  function computeLayout(clicked) {
    var width = grid.clientWidth;
    var reduced = document.documentElement.classList.contains("reduce-motion");
    var gap = Math.max(20, Math.min(40, width * 0.035));
    var margin = Math.max(10, Math.min(28, width * 0.022));
    var step = Math.min(8, width * 0.018);
    var scale = Math.min(SCALE, 200 / clicked.offsetWidth);
    var rail = reduced ? gap : Math.ceil(gap + margin + clicked.offsetHeight * scale + 2 * step);
    var textHeight = inner.offsetHeight;

    grid.style.setProperty("--explode-rail", rail + "px");
    grid.style.setProperty("--explode-height", (textHeight + 2 * rail) + "px");
    if (reduced) return;

    var centerY = grid.clientHeight / 2;
    var clickedRow = Math.floor(tiles.indexOf(clicked) / 2);
    var piles = [0, 0, 0, 0];

    tiles.forEach(function (tile, index) {
      // Offset geometry stays stable while the cards are already transformed.
      var left = index % 2 === 0;
      var row = Math.floor(index / 2);
      var above = row === clickedRow ? row < 1 : row < clickedRow;
      var pile = (above ? 0 : 2) + (left ? 0 : 1);
      var stagger = piles[pile]++ * step;
      var scaledW = tile.offsetWidth * scale;
      var scaledH = tile.offsetHeight * scale;
      var edgeX = margin + scaledW / 2 + stagger;
      var distanceY = textHeight / 2 + gap + scaledH / 2 + stagger;
      var targetX = left ? edgeX : width - edgeX;
      var targetY = centerY + (above ? -distanceY : distanceY);

      tile.style.setProperty("--explode-x", (targetX - tile.offsetLeft - tile.offsetWidth / 2) + "px");
      tile.style.setProperty("--explode-y", (targetY - tile.offsetTop - tile.offsetHeight / 2) + "px");
      tile.style.setProperty("--explode-scale", String(scale));
    });
  }

  function open(tile, keyboard) {
    active = tile;
    renderDesc(tile);
    tiles.forEach(function (el) { el.classList.toggle("is-active", el === tile); });
    grid.classList.add("is-exploded");
    computeLayout(tile);
    desc.setAttribute("aria-hidden", "false");
    desc.inert = false;
    tile.setAttribute("aria-expanded", "true");
    if (keyboard) inner.focus({ preventScroll: true });

    var rect = inner.getBoundingClientRect();
    if (rect.top < 96 || rect.top + Math.min(rect.height, 220) > window.innerHeight) {
      inner.scrollIntoView({
        block: "start",
        behavior: document.documentElement.classList.contains("reduce-motion") ? "auto" : "smooth"
      });
    }
  }

  function close() {
    if (!active) return;
    if (desc.contains(document.activeElement)) active.focus({ preventScroll: true });
    active.setAttribute("aria-expanded", "false");
    grid.classList.remove("is-exploded");
    desc.setAttribute("aria-hidden", "true");
    desc.inert = true;
    tiles.forEach(function (el) { el.classList.remove("is-active"); });
    active = null;
  }

  tiles.forEach(function (tile) {
    tile.setAttribute("aria-controls", desc.id);
    tile.setAttribute("aria-expanded", "false");
    tile.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      open(tile, e.detail === 0);
    });
  });

  document.addEventListener("click", function (event) {
    if (!active || slot.cta.contains(event.target)) return;
    if (tiles.some(function (tile) { return tile.contains(event.target); })) {
      event.preventDefault();
      event.stopPropagation();
    }
    close();
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && active) close();
  });

  function updateLayout() {
    if (active) computeLayout(active);
  }
  window.addEventListener("resize", updateLayout, { passive: true });
  if ("ResizeObserver" in window) new ResizeObserver(updateLayout).observe(inner);
  window.addEventListener("cosgral:langchange", function () {
    if (!active) return;
    renderDesc(active);
    updateLayout();
  });
})();
