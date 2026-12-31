// Hooks for the emulator smoke test and store screenshots: play a day by the orders (some served
// wrong on purpose), stop at any point, and jump to the other screens.
import { core } from "./kit/core";
import { go, wait } from "./kit/ui";
import { dayScreen, regularsScreen, titleScreen, townScreen, upgradesScreen, type Order } from "./screens";

type W = Window & Record<string, any>;
async function until(f: () => boolean, ms = 20000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (f()) return true;
    await wait(80);
  }
  return false;
}
const text = () => (document.querySelector("#app .screen") as HTMLElement | null)?.innerText.slice(0, 400) ?? "";
const click = (sel: string) => (document.querySelector(sel) as HTMLElement | null)?.click();

export function installTestHooks(): void {
  const w = window as W;
  w.__g = {
    core,
    text,
    go: { title: () => go(titleScreen()), upgrades: () => go(upgradesScreen()), town: () => go(townScreen()), regulars: () => go(regularsScreen()) },
    /** Plays a day by the orders; customers in `wrong` get the wrong sugar and a raw boil. Stops when customer `stop` reaches the counter (-1: to the end). */
    async auto(wrong: number[] = [], stop = -1, pace = 250, daily?: number) {
      go(dayScreen(daily === undefined ? {} : { daily }));
      // the first-day how-to sheet shows once the 3D stall has loaded, which can take a while on a slow phone
      if (await until(() => !!document.querySelector(".sheet-wrap .btn.primary") || w.__day?.phase === "order", 45000) && document.querySelector(".sheet-wrap .btn.primary")) {
        await wait(300);
        click(".sheet-wrap .btn.primary");
      }
      if (!(await until(() => !!w.__day?.day, 30000))) return "no day: " + text();
      for (;;) {
        const ok = await until(() => {
          if (w.__day?.phase === "wait" && w.__day.nextAt >= 0) w.__day.skipTo(w.__day.nextAt);
          return w.__day && (w.__day.phase === "order" || w.__day.phase === "done");
        }, 90000);
        if (!ok) return "stuck: " + text();
        if (w.__day.phase === "done") break;
        const i: number = w.__day.front;
        if (i === stop) return "stopped at " + i;
        const o: Order = w.__day.day.customers[i].order;
        const bad = wrong.includes(i);
        await wait(pace);
        w.__day.set({ spice: o.spice, leaves: o.leaves, sugar: bad ? (o.sugar + 2) % 4 : o.sugar, cups: o.cups, kulhad: o.kulhad, snacks: [...o.snacks] });
        await wait(pace);
        w.__day.boilNow();
        await until(() => w.__day.boil >= (bad ? 0.3 : 0.92), 20000);
        w.__day.pour();
        await until(() => w.__day.phase !== "serving" && w.__day.phase !== "boiling", 10000);
      }
      if (!(await until(() => !!document.querySelector(".screen.results"), 60000))) return "no results: " + text();
      await wait(400);
      return text();
    },
  };
}
