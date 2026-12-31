// Screens: the title (the stall with a customer or two), a day at the stall (orders, the brew, the
// boil and the pour), the results, the town (spots to set up at), the regulars' scrapbook,
// upgrades and settings.
import { afterRound } from "./kit/adplan";
import { core } from "./kit/core";
import { icon } from "./kit/icons";
import { keepAwake, rewardedReady, showRewarded } from "./kit/native";
import { askIfDue, noteGoodMoment } from "./kit/review";
import { settingsScreen } from "./kit/settings";
import { sfx, vibrate } from "./kit/sound";
import { go, h, sheet, toast, wait, type Screen } from "./kit/ui";
import { Loop } from "./kit/loop";
import { randomLook, type Look, type Person } from "./cast";
import * as THREE from "three";
import { Stall } from "./world";
import * as L from "./lines";

const PRIVACY = "https://anuragstpl.github.io/chaistall/privacy/";
const S = (d: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ic = {
  heart: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.8 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.6 3.3 4.4 6.7-1.7 4.7-9.2 9.3-9.2 9.3z" fill="#e0533d" stroke="#8a2c25" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
  heartBig: `<svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.8 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.6 3.3 4.4 6.7-1.7 4.7-9.2 9.3-9.2 9.3z" fill="currentColor" stroke="#7a2a20" stroke-width="1.1" stroke-linejoin="round"/></svg>`,
  coin: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FFC531" stroke="#B8860B" stroke-width="1.6"/><path d="M14.8 7.5H9.2M9.2 10.2h5.6M10 7.5c3.2 0 3.6 5.4 0 5.4H9.2l5 4.6" stroke="#8a5a00" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  cup: S('<path d="M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c0 1 1 1 1 2s-1 1-1 2M12 3.5c0 1 1 1 1 2s-1 1-1 2"/>', 20),
  map: S('<path d="M9 4.5l-5 2v13l5-2 6 2 5-2v-13l-5 2z"/><path d="M9 4.5v13M15 6.5v13"/>', 20),
  book: S('<path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4zM20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z"/>', 20),
  up: S('<path d="M12 19V5M5 12l7-7 7 7"/>', 20),
  sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 20),
  pause: S('<path d="M9 5v14M15 5v14"/>', 20),
  flame: S('<path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-4 3.5-5.5 4-10 2.5 1.5 4 4 4 6.5 1-0.6 1.6-1.7 1.8-3 1.6 1.5 3.2 3.6 3.2 6.5 0 3.4-2.6 6-6.5 6z"/>', 22),
  pour: S('<path d="M4 6h10l-1 4H5z"/><path d="M14 7.5l4-2"/><path d="M15 12c0 2 2 3 2 5"/><path d="M9 14h10v3a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4z"/>', 22),
  pin: S('<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>', 18),
};

// ---- the core's data ---------------------------------------------------------------------------

interface Up { what: string; have: number; max: number; price: number | null }
interface RegularBrief { id: string; name: string; who: string; beat: number; beats: number }
interface SpotInfo { i: number; id: string; name: string; cost: number; hearts: number; about: string; owned: boolean; here: boolean; regulars: RegularBrief[] }
interface State { day: number; coins: number; hearts: number; served: number; upgrades: Up[]; spots: SpotInfo[]; spot: number; bestDay: number; canDouble: boolean; dailyLast: number; dailyStreak: number }
export interface Order { spice: string; sugar: number; leaves: number; cups: number; kulhad: boolean; snacks: string[] }
interface Customer { look: number; regular: string | null; name: string; beat: number; line: string; at: number; patience: number; order: Order }
export interface Day { n: number; spot: string; spot_name: string; customers: Customer[]; spices: string[]; snacks: string[]; kulhad: boolean; boil_secs: number; cups_max: number }
interface Judged { hearts: number; pay: number; tip: number; off: string[]; boil: string }
interface Served { judged: Judged; beat: { id: string; n: number; of: number } | null }
interface Close { pay: number; tips: number; hearts: number; maxHearts: number; served: number; left: number; streak: number; state: State }
interface StoryEntry { id: string; name: string; who: string; spot: string; spotName: string; beats: string[]; of: number; usual: { spice: string; sugar: number; leaves: number; snack: string } | null }

const SPICE: Record<string, string> = { masala: "Masala", ginger: "Ginger", elaichi: "Elaichi", none: "Plain" };
const SNACK: Record<string, string> = { biscuit: "Biscuit", rusk: "Rusk", samosa: "Samosa", bun_maska: "Bun maska", pakora: "Pakora" };
const SPICE_TINT: Record<string, string> = { masala: "#a8693a", ginger: "#b98a4c", elaichi: "#b9a066", none: "#b4834f" };
const UP_TEXT: Record<string, [string, string[]]> = {
  recipes: ["Recipes", ["Learn ginger chai", "Learn elaichi chai"]],
  snacks: ["Snacks", ["Sell rusk", "Sell samosas", "Sell bun maska", "Sell pakoras"]],
  pan: ["Bigger pan", ["Brew 3 glasses at once", "Brew 4 glasses at once"]],
  stove: ["Better stove", ["A faster boil", "An even faster boil"]],
  kulhad: ["Clay cups", ["Serve chai in a kulhad"]],
  bench: ["Benches", ["A second bench: more customers a day", "A third bench: even more"]],
  decor: ["Make it cosy", ["Plants and marigolds: people wait longer", "A radio: bigger tips", "String lights: bigger tips still"]],
};

/** How each regular looks, so you know them when they come back. */
const REG_LOOK: Record<string, Partial<Look>> = {
  ravi: { hair: "hair_short", hairColor: "#1d1410", top: "top_short", topColor: "#3b7dd8", bottom: "trousers", bottomColor: "#33425b", extras: ["glasses", "backpack"], extraColor: "#e88a3a", skin: "#c58c63", height: 1.02, width: 0.95 },
  meena: { hair: "hair_bun", hairColor: "#3b2417", top: "robe", topColor: "#d46a9a", bottom: null, extras: ["glasses"], skin: "#dba882", height: 0.94, width: 1.08 },
  raju: { hair: "hair_short", hairColor: "#1d1410", top: "top_long", topColor: "#c7b8a1", bottom: "trousers", bottomColor: "#6b5b4b", extras: ["moustache", "cap"], extraColor: "#6b5b4b", skin: "#a06a45", height: 1.0, width: 1.02 },
  clara: { hair: "hair_long", hairColor: "#e3c27a", top: "top_short", topColor: "#f2c14e", bottom: "shorts", bottomColor: "#2f4b3a", extras: ["sunhat", "backpack"], extraColor: "#e8d06a", skin: "#f6d7c3", height: 1.04, width: 0.94 },
  kabir: { hair: "hair_curly", hairColor: "#1d1410", top: "top_long", topColor: "#3a4250", bottom: "trousers", bottomColor: "#2b3240", extras: ["beard"], skin: "#c58c63", height: 1.03, width: 0.92 },
  pandey: { hair: "hair_short", hairColor: "#1d1410", top: "top_long", topColor: "#c7b8a1", bottom: "trousers", bottomColor: "#6b5b4b", extras: ["moustache", "cap"], extraColor: "#7a5a3a", skin: "#a06a45", height: 1.05, width: 1.14 },
  dolly: { hair: "hair_long", hairColor: "#3b2417", top: "robe", topColor: "#e88a3a", bottom: null, extras: [], skin: "#7a4b2f", height: 0.93, width: 1.0 },
  sethji: { hair: null, top: "top_long", topColor: "#f4efe3", bottom: "trousers", bottomColor: "#f4efe3", extras: ["glasses", "moustache"], hairColor: "#9a9a9a", skin: "#dba882", height: 0.98, width: 1.16 },
  noor: { hair: "hair_bob", hairColor: "#1d1410", top: "top_short", topColor: "#7fb069", bottom: "trousers", bottomColor: "#33425b", extras: ["backpack"], extraColor: "#9b59b6", skin: "#eec4a6", height: 0.95, width: 0.94 },
  baba: { hair: null, top: "top_short", topColor: "#e2b0a0", bottom: "shorts", bottomColor: "#4b3b2f", extras: ["beard", "sunhat"], extraColor: "#c7b8a1", hairColor: "#e9e4dc", skin: "#7a4b2f", height: 0.97, width: 1.0 },
  anya: { hair: "hair_bob", hairColor: "#7b2f22", top: "top_long", topColor: "#3a4250", bottom: "trousers", bottomColor: "#2b3240", extras: ["glasses"], skin: "#f6d7c3", height: 1.0, width: 0.93 },
  vikram: { hair: "hair_short", hairColor: "#3b2417", top: "top_long", topColor: "#2f6f8f", bottom: "trousers", bottomColor: "#3a3a3a", extras: [], skin: "#dba882", height: 1.04, width: 1.0 },
};
const hashId = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const lookFor = (c: { look: number; regular: string | null }): Look =>
  c.regular ? randomLook(hashId(c.regular), REG_LOOK[c.regular] ?? {}) : randomLook(c.look);

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Today in the game's calendar (days since 1 January 2027, local time). */
export function todayIndex(): number {
  const d = new Date();
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2027, 0, 1)) / 86400000);
}

const coinRow = (n: number) => h("span", { class: "coins" }, h("span", { html: ic.coin }), h("b", { id: "coin-n" }, String(n)));
const heartRow = (n: number) => h("span", { class: "coins" }, h("span", { html: ic.heart }), h("b", {}, String(n)));
const backRow = (title: string, back: () => void, extra?: HTMLElement) =>
  h("div", { class: "row", style: { marginBottom: "14px" } }, h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: back }), h("h2", { class: "grow" }, title), extra ?? null);
const upLevels = (st: State) => Object.fromEntries(st.upgrades.map((u) => [u.what, u.have]));
const sugarText = (n: number) => (n === 0 ? "No sugar" : `${n} sugar`);
const orderText = (o: Order) =>
  [SPICE[o.spice] + (o.leaves > 1 ? ", kadak" : ""), sugarText(o.sugar), o.cups > 1 ? `${o.cups} glasses` : "", o.kulhad ? "kulhad" : "", ...o.snacks.map((s) => SNACK[s])].filter(Boolean).join(" · ");

// ---- title -----------------------------------------------------------------------------------

export function titleScreen(): Screen {
  let st3: Stall | null = null;
  let loop: Loop | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  return {
    banner: true,
    render() {
      return h("div", { class: "screen title" },
        h("div", { class: "title-stage" }, h("canvas", { id: "stage" })),
        h("div", { class: "title-top" }, h("div", { id: "coins-top", class: "row" }), h("div", { class: "grow" }), h("button", { class: "icon-btn glass", "aria-label": "Settings", html: icon.gear, onclick: () => go(settings()) })),
        h("div", { class: "spacer" }),
        h("div", { class: "title-card" },
          h("div", { class: "logo" }, h("span", { class: "l1" }, "Chai Stall"), h("span", { class: "l2" }, "Story")),
          h("p", { class: "tag" }, "Brew it right. Remember the regulars. Grow your stall across town."),
          h("div", { class: "col", id: "title-buttons" }),
        ),
      );
    },
    async mounted(root) {
      const st = await core<State>("state");
      root.querySelector("#coins-top")!.append(coinRow(st.coins), heartRow(st.hearts));
      const here = st.spots[st.spot];
      const doneToday = st.dailyStreak > 0 && st.dailyLast === todayIndex();
      root.querySelector("#title-buttons")!.append(
        h("button", { class: "btn primary wide big", id: "btn-play", onclick: () => go(dayScreen({})) }, h("span", { html: ic.cup }), ` Open the stall · Day ${st.day}`),
        h("p", { class: "where" }, h("span", { html: ic.pin }), ` ${here.name}`),
        h("button", { class: "btn wide daily", id: "btn-daily", disabled: doneToday, onclick: () => go(dayScreen({ daily: todayIndex() })) },
          h("span", { html: ic.sun }), doneToday ? " Morning rush done" : " Morning rush", st.dailyStreak ? h("small", {}, ` · ${st.dailyStreak} day${st.dailyStreak > 1 ? "s" : ""} in a row`) : null),
        h("div", { class: "row three" },
          h("button", { class: "btn wide", id: "btn-town", onclick: () => go(townScreen()) }, h("span", { html: ic.map }), h("span", {}, "Town")),
          h("button", { class: "btn wide", id: "btn-regulars", onclick: () => go(regularsScreen()) }, h("span", { html: ic.book }), h("span", {}, "Regulars")),
          h("button", { class: "btn wide", id: "btn-upgrades", onclick: () => go(upgradesScreen()) }, h("span", { html: ic.up }), h("span", {}, "Upgrades")),
        ),
      );
      if (!webglOk()) return;
      st3 = new Stall(root.querySelector<HTMLCanvasElement>("#stage")!);
      st3.idle = true;
      const fit = () => st3 && st3.resize(root.clientWidth, root.clientHeight);
      fit();
      window.addEventListener("resize", fit);
      await st3.load();
      if (!st3) return;
      st3.setSpot(here.id);
      st3.setUpgrades(upLevels(st));
      st3.setFill(0.55);
      st3.setFlame(true);
      st3.setBoil(0.6);
      fit();
      // a regular of this spot at the counter, and somebody sipping on the bench
      const regs = here.regulars.filter((r) => r.beat > 0);
      const first = regs.length ? { look: 0, regular: regs[0].id } : { look: 4100 + st.day, regular: null };
      const a = st3.arrive(lookFor(first));
      st3.reline(() => {
        a.setMood("happy");
        a.say(2.2);
      });
      const b = st3.person(lookFor({ look: 9000 + st.day * 7, regular: null }));
      const seat = st3.seats[0];
      if (seat) {
        seat.who = b;
        b.root.position.copy(seat.at);
        b.root.rotation.y = seat.face;
        st3.handOver(b, false);
        b.play("sip");
      }
      let k = 0;
      timer = setInterval(() => {
        if (!st3) return;
        k++;
        const p = st3.queue[0];
        if (p && k % 2 === 0) {
          p.setMood(k % 4 === 0 ? "happy" : "neutral");
          p.say(1.8);
        }
      }, 3200);
      loop = new Loop((dt) => st3?.step(dt));
      loop.start();
    },
    leave() {
      if (timer) clearInterval(timer);
      loop?.stop();
      st3?.dispose();
      st3 = null;
    },
  };
}

function settings(): Screen {
  return settingsScreen({
    about: "Chai Stall Story. Run a roadside chai stall: brew each order just right, remember your regulars and follow their stories, and grow your stall across town. Made by AIPATH DIGINEXT.",
    privacy: PRIVACY,
    onReset: async () => void (await core("reset")),
    back: () => go(titleScreen()),
    backIcon: icon.back,
  });
}

// ---- a day at the stall ----------------------------------------------------------------------

interface Brew { spice: string | null; leaves: number; sugar: number; cups: number; kulhad: boolean; snacks: string[] }
interface Cust { c: Customer; i: number; p: Person | null; joined: number; done: boolean; revealed: boolean }

export function dayScreen(opts: { daily?: number }): Screen {
  let stall: Stall | null = null;
  let loop: Loop | null = null;
  let day: Day | null = null;
  let state: State | null = null;
  let custs: Cust[] = [];
  let clock = 0;
  let paused = true;
  let front: Cust | null = null;
  let brew: Brew = fresh();
  let boiling = false;
  let boil = 0;
  let busy = false;
  let closing = false;
  let root!: HTMLElement;
  const beatsToday: Array<{ id: string; name: string; n: number; of: number }> = [];
  const bubbles = new Map<Cust, { el: HTMLElement; until: number }>();
  const rings = new Map<Cust, HTMLElement>();
  const W = window as unknown as Record<string, unknown>;

  function fresh(): Brew {
    return { spice: null, leaves: 0, sugar: 0, cups: 1, kulhad: false, snacks: [] };
  }

  const api = {
    get phase() { return closing ? "done" : !front ? "wait" : busy ? "serving" : boiling ? "boiling" : "order"; },
    get front() { return front ? front.i : -1; },
    get day() { return day; },
    get boil() { return boil; },
    get stall() { return stall; },
    get nextAt() { const n = custs.find((c) => !c.p && !c.done); return n && !custs.some((c) => c.p && !c.done) ? n.c.at : -1; },
    set(b: Partial<Brew>) { brew = { ...brew, ...b }; drawPanel(); },
    boilNow() { startBoil(); },
    pour() { void pour(); },
    skipTo(t: number) { clock = Math.max(clock, t); },
  };

  return {
    banner: false,
    render() {
      return h("div", { class: "screen game" },
        h("canvas", { id: "stage" }),
        h("div", { class: "hud" },
          h("button", { class: "icon-btn glass", "aria-label": "Pause", html: ic.pause, onclick: () => void pause() }),
          h("div", { class: "pill", id: "hud-day" }, "…"),
          h("div", { class: "grow" }),
          h("div", { class: "pill", id: "hud-left" }, ""),
          h("div", { class: "pill", id: "hud-coins" }, h("span", { html: ic.coin }), h("b", { id: "hud-coin-n" }, "0")),
        ),
        h("div", { id: "bubbles" }),
        h("div", { class: "panel brew", id: "panel" }, h("p", { class: "muted center" }, "Setting up the stall…")),
      );
    },
    async mounted(r) {
      root = r;
      W.__day = api;
      keepAwake(true);
      try {
        state = await core<State>("state");
        day = await core<Day>("start", opts.daily !== undefined ? { daily: opts.daily } : {});
      } catch (e) {
        toast(String(e));
        go(titleScreen());
        return;
      }
      custs = day.customers.map((c, i) => ({ c, i, p: null, joined: 0, done: false, revealed: false }));
      root.querySelector("#hud-day")!.textContent = opts.daily !== undefined ? "Morning rush" : `Day ${day.n} · ${day.spot_name}`;
      root.querySelector("#hud-coin-n")!.textContent = String(state.coins);
      updateLeft();
      drawPanel();
      if (!webglOk()) {
        root.querySelector("#panel")!.replaceChildren(h("p", {}, "This phone can't draw the 3D stall."));
        return;
      }
      stall = new Stall(root.querySelector<HTMLCanvasElement>("#stage")!);
      const fit = () => stall && stall.resize(root.clientWidth, root.clientHeight);
      fit();
      window.addEventListener("resize", fit);
      await stall.load();
      if (!stall) return;
      stall.setSpot(day.spot);
      stall.setUpgrades(upLevels(state));
      fit();
      loop = new Loop(step);
      loop.start();
      if (state.day === 1 && opts.daily === undefined && state.served === 0) await howTo();
      paused = false;
    },
    leave() {
      keepAwake(false);
      loop?.stop();
      stall?.dispose();
      stall = null;
      if (W.__day === api) delete W.__day;
    },
    back() {
      void pause();
      return true;
    },
  };

  // ---- the loop ----

  function step(dt: number): void {
    if (!stall || !day) return;
    if (!paused) {
      clock += dt;
      // customers walk up when their time comes; one a few seconds early if nobody's waiting
      const waiting = custs.some((c) => c.p && !c.done);
      for (const c of custs) {
        if (c.p || c.done) continue;
        if (clock >= c.c.at || (!waiting && c === custs.find((x) => !x.p && !x.done) && clock >= c.c.at - 6)) {
          if (clock < c.c.at) clock = c.c.at;
          arrive(c);
        }
        break;
      }
      // patience runs out
      for (const c of custs) {
        if (!c.p || c.done) continue;
        if (c === front && busy) continue;
        if (clock - c.joined > c.c.patience) giveUp(c);
      }
      if (boiling) {
        boil += dt / day.boil_secs;
        stall.setBoil(boil);
        if (boil >= 1.4) void pour();
        drawMeter();
      }
      if (!closing && custs.every((c) => c.done) && !stall.people.some((p) => stall!.queue.includes(p))) void close();
    }
    stall.step(paused ? 0 : dt);
    placeBubbles();
  }

  function arrive(c: Cust): void {
    if (!stall) return;
    c.p = stall.arrive(lookFor(c.c));
    c.joined = clock;
    c.p.userData.cust = c;
    stall.reline(onFront);
    updateLeft();
  }

  function onFront(): void {
    if (!stall) return;
    const p = stall.front;
    const c = (p?.userData.cust as Cust | undefined) ?? null;
    if (!c || c === front || c.done) return;
    front = c;
    brew = fresh();
    boil = 0;
    boiling = false;
    stall.setFill(0);
    stall.setBoil(0);
    stall.setFlame(false);
    c.p!.setMood("happy");
    c.p!.say(Math.min(3.2, 1 + c.c.line.length / 30));
    bubble(c, c.c.line, c.c.name || "");
    sfx.bell();
    drawPanel();
  }

  function giveUp(c: Cust): void {
    if (!stall || !c.p) return;
    c.done = true;
    void core("left", { i: c.i });
    const p = c.p;
    p.setMood("angry");
    p.play("angry");
    bubble(c, L.gaveUp[c.i % L.gaveUp.length], c.c.name, true);
    sfx.bad();
    vibrate(30);
    if (c === front) {
      front = null;
      boiling = false;
      stall.setFlame(false);
      stall.setFill(0);
      stall.setBoil(0);
    }
    setTimeout(() => {
      stall?.leave(p, "angry");
      clearBubble(c);
      drawPanel();
    }, 1300);
    updateLeft();
    drawPanel();
  }

  // ---- the brew panel ----

  function drawPanel(): void {
    const panel = root?.querySelector("#panel");
    if (!panel || !day) return;
    if (!front) {
      const next = custs.find((c) => !c.done);
      panel.replaceChildren(h("div", { class: "waiting" },
        h("span", { html: ic.cup }),
        h("p", {}, next ? (next.p ? "Here they come…" : "Wipe the counter. Someone will be along soon.") : "That's everyone for today!"),
        next && !next.p ? h("button", { class: "btn small", id: "btn-call", onclick: () => { clock = Math.max(clock, next.c.at); } }, "Call out \"Chai!\"") : null,
      ));
      return;
    }
    const c = front;
    const o = c.c.order;
    const usual = !!c.c.regular && c.c.beat > 0 && !c.revealed;
    const want = (on: boolean) => (on ? "ok" : "");
    const ticket = usual
      ? h("div", { class: "ticket usual" },
        h("div", { class: "grow" }, h("b", {}, `${c.c.name}'s usual`), h("small", {}, "You know this one… don't you?")),
        h("button", { class: "btn small ghost", id: "btn-remind", onclick: remind }, "Remind me"), h("i", { class: "pat", id: "pat" }))
      : h("div", { class: "ticket" },
        c.c.name ? h("b", { class: "who" }, c.c.name) : null,
        h("span", { class: `t ${want(brew.spice === o.spice)}` }, SPICE[o.spice]),
        h("span", { class: `t ${want(brew.leaves === o.leaves)}` }, o.leaves > 1 ? "Kadak" : "Normal"),
        h("span", { class: `t ${want(brew.sugar === o.sugar)}` }, sugarText(o.sugar)),
        o.cups > 1 ? h("span", { class: `t ${want(brew.cups === o.cups)}` }, `× ${o.cups}`) : null,
        o.kulhad ? h("span", { class: `t ${want(brew.kulhad)}` }, "Kulhad") : null,
        ...o.snacks.map((s) => h("span", { class: `t snack ${want(brew.snacks.includes(s))}` }, SNACK[s])),
        h("i", { class: "pat", id: "pat" }),
      );
    const stepper = (label: string, val: string, dec: () => void, inc: () => void, id: string) =>
      h("div", { class: "stepper" },
        h("small", {}, label),
        h("div", { class: "row" },
          h("button", { class: "st-btn", "aria-label": `Less ${label}`, id: `${id}-dec`, onclick: () => { dec(); tap(); } }, "−"),
          h("b", { id }, val),
          h("button", { class: "st-btn", "aria-label": `More ${label}`, id: `${id}-inc`, onclick: () => { inc(); tap(); } }, "+")));
    const locked = boiling || busy;
    panel.replaceChildren(
      ticket,
      h("div", { class: `controls ${locked ? "locked" : ""}` },
        h("div", { class: "chips spice" }, day.spices.map((s) => h("button", { class: `chip ${brew.spice === s ? "on" : ""}`, id: `spice-${s}`, onclick: () => { brew.spice = s; tap(); } }, SPICE[s]))),
        h("div", { class: "row steppers" },
          stepper("Tea leaves", brew.leaves === 0 ? "None" : brew.leaves === 1 ? "Normal" : "Kadak", () => (brew.leaves = Math.max(0, brew.leaves - 1)), () => (brew.leaves = Math.min(2, brew.leaves + 1)), "leaves"),
          stepper("Sugar", String(brew.sugar), () => (brew.sugar = Math.max(0, brew.sugar - 1)), () => (brew.sugar = Math.min(3, brew.sugar + 1)), "sugar"),
          stepper("Glasses", String(brew.cups), () => (brew.cups = Math.max(1, brew.cups - 1)), () => (brew.cups = Math.min(day!.cups_max, brew.cups + 1)), "cups"),
        ),
        h("div", { class: "chips snacks" },
          day.kulhad ? h("button", { class: `chip clay ${brew.kulhad ? "on" : ""}`, id: "btn-kulhad", onclick: () => { brew.kulhad = !brew.kulhad; tap(); } }, "Kulhad") : null,
          day.snacks.map((s) => {
            const n = brew.snacks.filter((x) => x === s).length;
            return h("button", { class: `chip snack ${n ? "on" : ""}`, id: `snack-${s}`, onclick: () => {
              brew.snacks = n >= 2 ? brew.snacks.filter((x) => x !== s) : [...brew.snacks, s];
              tap();
            } }, SNACK[s], n ? h("i", {}, n > 1 ? `×${n}` : "✓") : null);
          }),
        ),
      ),
      h("div", { class: "boil" },
        h("div", { class: "meter", id: "meter" }, h("i", { class: "z raw" }), h("i", { class: "z light" }), h("i", { class: "z perfect" }), h("i", { class: "z dark" }), h("i", { class: "z over" }), h("b", { class: "needle", id: "needle" })),
        boiling
          ? h("button", { class: "btn pour big", id: "btn-pour", onclick: () => void pour() }, h("span", { html: ic.pour }), " Pour!")
          : h("button", { class: "btn primary big", id: "btn-boil", disabled: busy, onclick: startBoil }, h("span", { html: ic.flame }), " Boil"),
      ),
    );
    drawMeter();
    // the pan shows what's in it
    if (stall) {
      const any = brew.leaves > 0 || brew.spice !== null;
      stall.setFill(any || boiling ? 0.45 + 0.12 * (brew.cups - 1) : 0.3);
      const base = new THREE.Color("#e9dcc0");
      const tea = new THREE.Color(SPICE_TINT[brew.spice ?? "none"]);
      stall.setBrewColor(base.lerp(tea, Math.min(1, brew.leaves * 0.45 + (boiling ? boil * 0.3 : 0))));
    }
  }

  function tap(): void {
    sfx.tap();
    drawPanel();
  }

  function drawMeter(): void {
    const n = root?.querySelector<HTMLElement>("#needle");
    if (n) n.style.left = `${Math.min(100, (boil / 1.4) * 100)}%`;
    if (boiling && stall) {
      const tea = SPICE_TINT[brew.spice ?? "none"];
      const base = new THREE.Color("#e9dcc0");
      stall.setBrewColor(base.lerp(new THREE.Color(tea), Math.min(1, brew.leaves * 0.45 + boil * 0.3)).multiplyScalar(boil > 1.2 ? 0.8 : 1));
    }
  }

  function remind(): void {
    if (!front) return;
    front.revealed = true;
    front.joined -= front.c.patience * 0.15;
    front.p?.setMood("worried");
    front.p?.say(1.4);
    bubble(front, L.remind[front.i % L.remind.length], front.c.name);
    drawPanel();
  }

  function startBoil(): void {
    if (!front || busy || boiling || !stall) return;
    if (!brew.spice) return toast("Pick a chai first: masala, ginger…");
    if (brew.leaves === 0) return toast("Add some tea leaves");
    boiling = true;
    boil = 0;
    stall.setFlame(true);
    sfx.whoosh();
    drawPanel();
  }

  async function pour(): Promise<void> {
    if (!front || !boiling || busy || !stall || !day) return;
    busy = true;
    boiling = false;
    const c = front;
    const p = c.p!;
    stall.setFlame(false);
    const b = { ...brew, spice: brew.spice ?? "none", boil, waited: Math.min(1, (clock - c.joined) / c.c.patience) };
    let res: Served;
    try {
      res = await core<Served>("serve", { i: c.i, brew: b });
    } catch (e) {
      toast(String(e));
      busy = false;
      return;
    }
    c.done = true;
    const j = res.judged;
    stall.setFill(0);
    stall.setBoil(0);
    stall.handOver(p, b.kulhad);
    const mood = j.hearts === 3 ? "happy" : j.hearts === 2 ? "happy" : j.hearts === 1 ? "worried" : "angry";
    p.setMood(mood);
    if (j.hearts === 3) p.play("happy");
    else if (j.hearts === 0) p.play("angry");
    else p.say(1.4);
    const line = L.reaction(j.hearts, j.off, { sugar: b.sugar - c.c.order.sugar, leaves: b.leaves - c.c.order.leaves }, c.i * 7 + day.n);
    bubble(c, line, c.c.name, j.hearts === 0);
    floatGain(j);
    if (j.hearts === 3) sfx.great();
    else if (j.hearts >= 1) sfx.good();
    else sfx.bad();
    vibrate(j.hearts === 0 ? 40 : 12);
    if (res.beat) {
      const rg = { id: res.beat.id, name: c.c.name, n: res.beat.n, of: res.beat.of };
      beatsToday.push(rg);
      setTimeout(() => toast(`${rg.name}'s story · ${rg.n} of ${rg.of}`, 2200), 900);
    }
    if (state) {
      state.coins += j.pay + j.tip;
      root.querySelector("#hud-coin-n")!.textContent = String(state.coins);
    }
    drawPanel();
    await wait(1700);
    clearBubble(c);
    front = null;
    busy = false;
    brew = fresh();
    if (stall) {
      if (j.hearts > 0) stall.leaveHappy(p, mood, 5 + (c.i % 4));
      else stall.leave(p, "angry");
      stall.reline(onFront);
    }
    updateLeft();
    drawPanel();
  }

  function floatGain(j: Judged): void {
    const box = root.querySelector("#bubbles")!;
    const n = h("div", { class: "gain" },
      h("span", { class: "hearts" }, Array.from({ length: 3 }, (_, k) => h("i", { class: k < j.hearts ? "on" : "", html: ic.heart }))),
      h("b", {}, h("span", { html: ic.coin }), ` +${j.pay + j.tip}`), j.tip ? h("small", {}, ` (tip ${j.tip})`) : null);
    box.append(n);
    setTimeout(() => n.remove(), 1900);
  }

  function updateLeft(): void {
    const left = custs.filter((c) => !c.done).length;
    const el = root?.querySelector("#hud-left");
    if (el) el.textContent = `${left} to go`;
  }

  // ---- speech bubbles and patience ----

  function bubble(c: Cust, text: string, who: string, cross = false): void {
    const box = root.querySelector("#bubbles")!;
    bubbles.get(c)?.el.remove();
    const el = h("div", { class: `bubble ${cross ? "cross" : ""}` }, who ? h("b", {}, who) : null, h("span", {}, text));
    box.append(el);
    bubbles.set(c, { el, until: clock + Math.max(3.2, text.length / 14) });
  }
  function clearBubble(c: Cust): void {
    bubbles.get(c)?.el.remove();
    bubbles.delete(c);
  }
  function placeBubbles(): void {
    if (!stall || !root) return;
    const box = root.querySelector("#bubbles")!;
    const rr = root.getBoundingClientRect();
    for (const [c, b] of bubbles) {
      if (!c.p || (!busy && clock > b.until && c !== front && c.done)) {
        clearBubble(c);
        continue;
      }
      if (c === front && clock > b.until && !busy) {
        b.el.classList.add("small");
      }
      const at = stall.headOnPage(c.p);
      b.el.style.transform = `translate(${Math.round(at.x - rr.left)}px, ${Math.round(at.y - rr.top)}px) translate(-50%, -100%)`;
    }
    // a patience ring over everyone waiting
    for (const c of custs) {
      let el = rings.get(c);
      const show = c.p && !c.done && c !== front;
      if (!show) {
        if (el) {
          el.remove();
          rings.delete(c);
        }
        continue;
      }
      if (!el) {
        el = h("div", { class: "ring" });
        box.append(el);
        rings.set(c, el);
      }
      const left = Math.max(0, 1 - (clock - c.joined) / c.c.patience);
      const at = stall.headOnPage(c.p!);
      el.style.setProperty("--p", String(left));
      el.classList.toggle("low", left < 0.3);
      el.style.transform = `translate(${Math.round(at.x - rr.left)}px, ${Math.round(at.y - rr.top + 22)}px) translate(-50%, -50%)`;
    }
    if (front && !busy) {
      const bar = root.querySelector<HTMLElement>("#pat");
      const left = Math.max(0, 1 - (clock - front.joined) / front.c.patience);
      bar?.style.setProperty("--p", String(left));
      bar?.classList.toggle("low", left < 0.3);
    }
  }

  // ---- closing time ----

  async function close(): Promise<void> {
    if (closing) return;
    closing = true;
    await wait(1200);
    let res: Close;
    try {
      res = await core<Close>("close");
    } catch (e) {
      toast(String(e));
      go(titleScreen());
      return;
    }
    if (res.hearts >= res.maxHearts * 0.8) noteGoodMoment(2);
    await afterRound();
    go(resultsScreen(res, opts, beatsToday));
  }

  async function howTo(): Promise<void> {
    paused = true;
    await sheet(h("div", { class: "howto" },
      h("h3", {}, "Your first day at the stall"),
      h("ol", {},
        h("li", {}, "Read the order on the ticket."),
        h("li", {}, "Pick the chai, then add tea leaves and sugar. Kadak means two spoons of leaves."),
        h("li", {}, "Tap Boil, and Pour when the needle is in the green. Too soon is raw; too late boils over."),
        h("li", {}, "Regulars come back with their stories. Serve them well and the story moves on."),
      ),
    ), [{ label: "Open the stall", value: "go", kind: "primary" }]);
    paused = false;
  }

  async function pause(): Promise<void> {
    if (paused) return;
    paused = true;
    const ans = await sheet(h("div", {}, h("h3", {}, "Close up early?"), h("p", {}, "If you leave now, today won't count and the customers go home.")), [
      { label: "Close the stall", value: "leave", kind: "ghost" },
      { label: "Keep brewing", value: "stay", kind: "primary" },
    ]);
    if (ans === "leave") go(titleScreen());
    else paused = false;
  }
}

// ---- results ---------------------------------------------------------------------------------

function resultsScreen(res: Close, opts: { daily?: number }, beats: Array<{ id: string; name: string; n: number; of: number }>): Screen {
  return {
    banner: true,
    render() {
      const share = res.maxHearts ? res.hearts / res.maxHearts : 0;
      const title = opts.daily !== undefined ? "Morning rush done" : share >= 0.85 ? "What a day!" : share >= 0.6 ? "A good day" : "A slow day";
      return h("div", { class: "screen results" },
        h("div", { class: "res-card" },
          h("h2", {}, title),
          h("div", { class: "big-hearts" }, h("span", { html: ic.heartBig }), h("b", {}, `${res.hearts}`), h("small", {}, ` / ${res.maxHearts}`)),
          h("div", { class: "res-rows" },
            h("div", {}, h("span", {}, "Glasses served"), h("b", {}, String(res.served))),
            res.left ? h("div", {}, h("span", {}, "Walked off"), h("b", {}, String(res.left))) : null,
            h("div", {}, h("span", {}, "Tips"), h("b", {}, String(res.tips))),
            opts.daily !== undefined ? h("div", {}, h("span", {}, "Rush streak"), h("b", {}, `${res.streak} day${res.streak === 1 ? "" : "s"}`)) : null,
            h("div", { class: "pay" }, h("span", {}, "Takings"), h("b", {}, h("span", { html: ic.coin }), ` ${res.pay}`)),
          ),
          beats.length ? h("div", { class: "beats" }, h("small", {}, "Stories moved on"), beats.map((b) => h("p", {}, h("b", {}, b.name), ` · ${b.n} of ${b.of}`))) : null,
          h("div", { class: "col", id: "res-buttons" }),
        ),
      );
    },
    mounted(root) {
      const box = root.querySelector("#res-buttons")!;
      if (res.state.canDouble && rewardedReady()) {
        const b = h("button", { class: "btn reward wide", id: "btn-double", onclick: async () => {
          b.setAttribute("disabled", "");
          if (await showRewarded()) {
            await core("double");
            toast(`Takings doubled: +${res.pay}`);
            b.remove();
          } else b.removeAttribute("disabled");
        } }, h("span", { html: ic.coin }), " Double the takings");
        box.append(b);
      }
      box.append(
        opts.daily !== undefined
          ? h("button", { class: "btn primary wide big", id: "btn-next", onclick: () => go(titleScreen()) }, "Done")
          : h("button", { class: "btn primary wide big", id: "btn-next", onclick: () => go(dayScreen({})) }, `Day ${res.state.day}`),
        h("div", { class: "row" },
          h("button", { class: "btn wide", onclick: () => go(upgradesScreen()) }, h("span", { html: ic.up }), " Upgrades"),
          h("button", { class: "btn wide", onclick: () => go(titleScreen()) }, "Home"),
        ),
      );
      if (res.hearts >= res.maxHearts * 0.9) askIfDue(3);
    },
  };
}

// ---- the town, the regulars, upgrades ---------------------------------------------------------

export function townScreen(): Screen {
  let onMsg: ((e: MessageEvent) => void) | null = null;
  return {
    banner: true,
    render() {
      return h("div", { class: "screen list town" },
        backRow("Town", () => go(titleScreen()), h("div", { id: "coins-town", class: "row" })),
        h("div", { class: "map-wrap" }, h("iframe", { id: "map", title: "Map of the town", src: `${import.meta.env.BASE_URL || "/"}town/index.html` })),
        h("div", { class: "col", id: "spots" }));
    },
    async mounted(root) {
      const draw = (st: State) => {
        root.querySelector("#coins-town")!.replaceChildren(coinRow(st.coins), heartRow(st.hearts));
        root.querySelector("#spots")!.replaceChildren(...st.spots.map((sp) => {
          const met = sp.regulars.filter((r) => r.beat > 0).length;
          const can = sp.owned || (st.hearts >= sp.hearts && st.coins >= sp.cost);
          const btn = sp.here
            ? h("span", { class: "done" }, "You're here")
            : sp.owned
              ? h("button", { class: "btn", id: `move-${sp.id}`, onclick: () => move(sp) }, "Move here")
              : st.hearts < sp.hearts
                ? h("span", { class: "need" }, h("span", { html: ic.heart }), ` ${sp.hearts}`)
                : h("button", { class: "btn primary", id: `move-${sp.id}`, disabled: !can, onclick: () => move(sp) }, h("span", { html: ic.coin }), ` ${sp.cost}`);
          return h("div", { class: `card spot ${sp.here ? "here" : ""}`, id: `spot-${sp.id}` },
            h("div", { class: "grow" }, h("b", {}, sp.name), h("p", {}, sp.about),
              h("small", {}, `${sp.regulars.length} regulars · ${met} met`)),
            btn);
        }));
        const frame = root.querySelector<HTMLIFrameElement>("#map");
        frame?.contentWindow?.postMessage({ chai: "spots", spots: st.spots.map((s) => ({ id: s.id, owned: s.owned, here: s.here })) }, "*");
      };
      const move = async (sp: SpotInfo) => {
        try {
          const st = await core<State>("move", { i: sp.i });
          sfx.good();
          toast(sp.owned ? `The stall is at ${sp.name} now` : `New spot: ${sp.name}!`);
          draw(st);
        } catch (e) {
          toast(String(e));
        }
      };
      const st = await core<State>("state");
      draw(st);
      // the map says which place was tapped: scroll to its card
      onMsg = (e: MessageEvent) => {
        const id = (e.data as { chai?: string; place?: string })?.place;
        if ((e.data as { chai?: string })?.chai !== "tap" || !id) return;
        const card = root.querySelector<HTMLElement>(`#spot-${id}`);
        card?.scrollIntoView({ behavior: "smooth", block: "center" });
        card?.classList.add("flash");
        setTimeout(() => card?.classList.remove("flash"), 900);
      };
      window.addEventListener("message", onMsg);
      root.querySelector<HTMLIFrameElement>("#map")?.addEventListener("load", async () => draw(await core<State>("state")));
    },
    leave() {
      if (onMsg) window.removeEventListener("message", onMsg);
    },
  };
}

export function regularsScreen(): Screen {
  return {
    banner: true,
    render() {
      return h("div", { class: "screen list" }, backRow("Regulars", () => go(titleScreen())), h("div", { class: "col", id: "regs" }));
    },
    async mounted(root) {
      const list = await core<StoryEntry[]>("story");
      const box = root.querySelector("#regs")!;
      const met = list.filter((r) => r.beats.length);
      if (!met.length) box.append(h("p", { class: "muted" }, "Nobody yet. Regulars come by every few days: serve them well and you'll hear their stories."));
      box.append(...list.map((r) => {
        if (!r.beats.length) return h("div", { class: "card reg unknown" }, h("b", {}, "Someone new"), h("p", {}, `Comes by ${r.spotName}.`));
        const u = r.usual!;
        return h("div", { class: "card reg", id: `reg-${r.id}` },
          h("div", { class: "row" }, h("b", { class: "grow" }, r.name), h("small", {}, `${r.beats.length} of ${r.of}`)),
          h("p", { class: "who" }, `${r.who[0].toUpperCase()}${r.who.slice(1)}, at ${r.spotName}.`),
          h("p", { class: "usual" }, "Usual: ", h("b", {}, [SPICE[u.spice] + (u.leaves > 1 ? ", kadak" : ""), sugarText(u.sugar), u.snack ? SNACK[u.snack] : ""].filter(Boolean).join(" · "))),
          h("div", { class: "beats" }, r.beats.map((b) => h("q", {}, b))),
          r.beats.length >= r.of ? h("p", { class: "end" }, "Their story is complete.") : null);
      }));
    },
  };
}

export function upgradesScreen(): Screen {
  return {
    banner: true,
    render() {
      return h("div", { class: "screen list" }, backRow("Upgrades", () => go(titleScreen()), h("div", { id: "coins-up" })), h("div", { class: "col", id: "ups" }));
    },
    async mounted(root) {
      const draw = (st: State) => {
        root.querySelector("#coins-up")!.replaceChildren(coinRow(st.coins));
        root.querySelector("#ups")!.replaceChildren(
          ...st.upgrades.map((u) => {
            const [name, steps] = UP_TEXT[u.what];
            const pips = h("div", { class: "pips" }, Array.from({ length: u.max }, (_, k) => h("i", { class: k < u.have ? "on" : "" })));
            return h("div", { class: "card up" },
              h("div", { class: "grow" }, h("b", {}, name), h("p", {}, u.have < u.max ? steps[u.have] : steps[u.max - 1]), pips),
              u.price === null
                ? h("span", { class: "done" }, "All done")
                : h("button", { class: "btn primary", id: `buy-${u.what}`, disabled: st.coins < u.price, onclick: async () => {
                  try {
                    draw(await core<State>("buy", { what: u.what }));
                    sfx.coin();
                  } catch (e) {
                    toast(String(e));
                  }
                } }, h("span", { html: ic.coin }), ` ${u.price}`));
          }),
        );
      };
      draw(await core<State>("state"));
    },
  };
}

export { orderText };
