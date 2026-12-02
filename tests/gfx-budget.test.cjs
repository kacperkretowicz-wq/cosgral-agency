const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

const source = fs.readFileSync("designkopia/cosgral-agency/gfx-budget.js", "utf8");

function setup({ deviceMemory, saveData = false, dpr = 3 } = {}) {
  let now = 0;
  const listeners = {};
  const classes = new Set();
  const window = {
    devicePixelRatio: dpr,
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
  };
  const context = {
    window,
    navigator: { deviceMemory, connection: { saveData } },
    performance: { now: () => now },
    document: {
      addEventListener: () => {},
      documentElement: { classList: { add: (c) => classes.add(c) } },
    },
  };
  vm.runInNewContext(source, context);
  const gfx = window.cosgralGfx;
  // Count how many frames an effect draws in `ms` of a 60 Hz display.
  const frames = (ms) => {
    let drawn = 0;
    for (const end = now + ms; now < end; now += 1000 / 60) if (gfx.allow("fx", now)) drawn++;
    return drawn;
  };
  const input = () => listeners.pointermove.forEach((fn) => fn());
  return { gfx, frames, input, classes, advance: (ms) => { now += ms; } };
}

test("full frame rate while the visitor interacts, 30 fps once idle", () => {
  const s = setup({ deviceMemory: 8 });
  s.input();
  const active = s.frames(1000);
  assert.ok(active >= 59 && active <= 61, `active frames ${active}`);
  s.advance(4000); // no input for 4 s
  const idle = s.frames(1000);
  assert.ok(idle >= 29 && idle <= 31, `idle frames ${idle}`);
  s.input();
  const again = s.frames(1000);
  assert.ok(again >= 59 && again <= 61, `frames after input ${again}`);
});

test("low-power devices stay at 30 fps and render at pixel ratio 1", () => {
  const s = setup({ deviceMemory: 2 });
  s.input();
  const f = s.frames(1000);
  assert.ok(f >= 29 && f <= 31, `frames ${f}`);
  assert.equal(s.gfx.dpr(1.5), 1);
  assert.ok(s.classes.has("gfx-low"));
});

test("Save-Data counts as low power; normal devices keep their pixel ratio cap", () => {
  assert.equal(setup({ deviceMemory: 8, saveData: true }).gfx.low, true);
  const normal = setup({ deviceMemory: undefined, dpr: 3 }); // iOS does not report memory
  assert.equal(normal.gfx.low, false);
  assert.equal(normal.gfx.dpr(1.5), 1.5);
});
