// The stall in 3D: the counter seen by the chaiwala, the pan on the stove (it fills, darkens, foams
// and boils over), customers walking up from the street, waiting in a line, taking their glass and
// sitting on the benches to sip, and the street of whichever spot the stall stands at.
import * as THREE from "three";
import { OutlineEffect } from "three/examples/jsm/effects/OutlineEffect.js";
import { INK, Person, loadModel, randomLook, toon, type Look, type Mood } from "./cast";

const BASE = import.meta.env.BASE_URL || "/";
const M = (f: string) => `${BASE}models/${f}`;

/** Sky, ground and light for each spot. */
const SPOT_LOOK: Record<string, { sky: [string, string]; ground: string; fog: string; sun: string; tile?: string }> = {
  lane: { sky: ["#8cc4e8", "#f3e6cc"], ground: "#d9c4a0", fog: "#efe2c8", sun: "#fff1d6", tile: "#cdb48c" },
  college: { sky: ["#9fd0ef", "#eef2e2"], ground: "#cfc6b4", fog: "#e8ead8", sun: "#fffaf0", tile: "#bfb4a0" },
  station: { sky: ["#a9c9e0", "#ece6da"], ground: "#c4bfb6", fog: "#e6e2da", sun: "#fff6ea", tile: "#b2ada4" },
  market: { sky: ["#f2b27a", "#f6e2c2"], ground: "#d2b48e", fog: "#f2dcc0", sun: "#ffe2b8", tile: "#bf9f78" },
  ghats: { sky: ["#f5a97f", "#fbe3c8"], ground: "#dccbaa", fog: "#f6dcc4", sun: "#ffd8b0", tile: "#cbb894" },
  office: { sky: ["#86b8e2", "#e6eef4"], ground: "#c9cdd2", fog: "#e2e8ee", sun: "#ffffff", tile: "#b5bac0" },
};

/** Stall props that upgrades bring out. */
const UPGRADE_PROPS: Record<string, (u: Record<string, number>) => boolean> = {
  tin_masala: () => true,
  ginger: (u) => u.recipes >= 1,
  tin_elaichi: (u) => u.recipes >= 2,
  jar_rusk: (u) => u.snacks >= 1, rusks: (u) => u.snacks >= 1,
  tray_samosa: (u) => u.snacks >= 2, samosas: (u) => u.snacks >= 2,
  tray_bun: (u) => u.snacks >= 3, buns: (u) => u.snacks >= 3,
  tray_pakora: (u) => u.snacks >= 4, pakoras: (u) => u.snacks >= 4,
  kulhads: (u) => u.kulhad >= 1,
  bench_2: (u) => u.bench >= 1, bench_3: (u) => u.bench >= 2,
  plants: (u) => u.decor >= 1, plant_leaves: (u) => u.decor >= 1,
  radio: (u) => u.decor >= 2,
  light_wire: (u) => u.decor >= 3, bulbs: (u) => u.decor >= 3, garland: (u) => u.decor >= 1,
};

interface Walk { p: Person; from: THREE.Vector3; to: THREE.Vector3; t: number; secs: number; face: number; then?: () => void }
interface Seat { at: THREE.Vector3; face: number; who: Person | null; bench: string }
interface Puff { o: THREE.Mesh; t: number; life: number; v: THREE.Vector3 }

export class Stall {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  effect: OutlineEffect;
  base!: { scene: THREE.Object3D; clips: THREE.AnimationClip[] };
  props: Record<string, THREE.Object3D> = {};
  backdrops: Record<string, THREE.Object3D> = {};
  people: Person[] = [];
  walks: Walk[] = [];
  queue: Person[] = [];
  seats: Seat[] = [];
  puffs: Puff[] = [];
  idle = false;
  /** 0 empty .. 1 full, how far the brew has boiled (0..1.4), and its colour. */
  fill = 0;
  boil = 0;
  brewColor = new THREE.Color("#c9905a");
  flameOn = false;
  private brewMesh: THREE.Mesh | null = null;
  private brewBaseY = 0;
  private foam: THREE.Mesh | null = null;
  private ground!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private t = 0;
  private puffT = 0;
  spotId = "lane";

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.effect = new OutlineEffect(this.renderer, { defaultThickness: 0.004, defaultColor: INK.toArray() as [number, number, number] });
  }

  async load(): Promise<void> {
    const [person, stall, town] = await Promise.all([loadModel(M("person.glb")), loadModel(M("stall.glb")), loadModel(M("town.glb"))]);
    this.base = person;
    this.build(stall.scene, town.scene);
  }

  private build(stall: THREE.Object3D, town: THREE.Object3D): void {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight("#ffffff", "#c8b89a", 1.7);
    s.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff1d6", 1.9);
    this.sun.position.set(-3, 7, 4);
    this.sun.target.position.set(0, 0, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -3, near: 1, far: 20 });
    this.sun.shadow.bias = -0.0006;
    s.add(this.sun, this.sun.target);
    // the ground: packed earth or paving with a faint grid of stones
    const tile = document.createElement("canvas");
    tile.width = tile.height = 128;
    const tex = new THREE.CanvasTexture(tile);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ map: tex }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.z = 8;
    this.ground.receiveShadow = true;
    s.add(this.ground);
    // a sky dome behind everything
    const sky = document.createElement("canvas");
    sky.width = 4;
    sky.height = 256;
    this.skyMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sky), side: THREE.BackSide, fog: false, depthWrite: false });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(45, 24, 12), this.skyMat);
    s.add(dome);
    const flat = (root: THREE.Object3D, shadows = true) => root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const glow = mat.emissiveIntensity > 0.5 && mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.1;
      m.material = toon(mat.color ?? "#cccccc", { shine: glow || ["flame", "bulb", "lantern"].includes(mat.name) });
      m.castShadow = shadows;
      m.receiveShadow = true;
    });
    flat(stall);
    flat(town, false);
    s.add(stall, town);
    stall.traverse((o) => {
      if (o !== stall && o.name && !(o.name in this.props)) this.props[o.name] = o;
    });
    for (const g of ["lane", "college", "station", "market", "ghats", "office"]) {
      const o = town.getObjectByName(`bd_${g}`);
      if (o) this.backdrops[g] = o;
    }
    // things handed over are clones of these; hide the originals
    for (const n of ["glass_full", "glass_tea", "kulhad_full", "kulhad_tea", "plate"]) if (this.props[n]) this.props[n].visible = false;
    // the brew: its own material so its colour can change
    const b = this.props.brew as THREE.Mesh | undefined;
    const brewMesh = b && ((b as THREE.Mesh).isMesh ? b : (b.getObjectByProperty("isMesh", true) as THREE.Mesh));
    if (brewMesh) {
      brewMesh.material = new THREE.MeshToonMaterial({ color: this.brewColor, gradientMap: (toon("#fff") as THREE.MeshToonMaterial).gradientMap, emissive: new THREE.Color("#3a2414") });
      brewMesh.receiveShadow = false;
      this.brewMesh = brewMesh;
      this.brewBaseY = this.props.brew.position.y;
      // foam: a pale disc that rises over the rim when it boils over
      const pan = this.props.pan;
      const box = new THREE.Box3().setFromObject(pan);
      const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.05, 24), toon("#efe2c8"));
      foam.position.set((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
      foam.visible = false;
      s.add(foam);
      this.foam = foam;
    }
    this.setSpot("lane");
    this.setFill(0);
    this.setFlame(false);
    this.makeSeats();
  }

  /** The street, sky and light of a spot. */
  setSpot(id: string): void {
    this.spotId = id;
    const L = SPOT_LOOK[id] ?? SPOT_LOOK.lane;
    for (const [g, o] of Object.entries(this.backdrops)) o.visible = g === id;
    const sky = this.skyMat.map!.image as HTMLCanvasElement;
    const sg = sky.getContext("2d")!;
    const grad = sg.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, L.sky[0]);
    grad.addColorStop(0.5, L.sky[1]);
    grad.addColorStop(1, L.sky[1]);
    sg.fillStyle = grad;
    sg.fillRect(0, 0, 4, 256);
    this.skyMat.map!.needsUpdate = true;
    const tile = (this.ground.material as THREE.MeshLambertMaterial).map!;
    const g = (tile.image as HTMLCanvasElement).getContext("2d")!;
    g.fillStyle = L.ground;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = L.tile ?? L.ground;
    g.lineWidth = 2;
    g.strokeRect(1, 1, 126, 126);
    g.beginPath();
    g.moveTo(64, 0);
    g.lineTo(64, 64);
    g.moveTo(0, 64);
    g.lineTo(128, 64);
    g.stroke();
    tile.needsUpdate = true;
    this.scene.fog = new THREE.Fog(L.fog, 14, 34);
    this.sun.color.set(L.sun);
    // the river at the ghats sits below the street: no ground in front of it
    this.ground.scale.set(1, id === "ghats" ? 0.416 : 1, 1);
    this.ground.position.z = id === "ghats" ? -3.7 : 8;
  }

  /** Shows the props the player's upgrades have bought. */
  setUpgrades(u: Record<string, number>): void {
    for (const [n, f] of Object.entries(UPGRADE_PROPS)) if (this.props[n]) this.props[n].visible = f(u);
    this.makeSeats();
  }

  private makeSeats(): void {
    const seats: Seat[] = [];
    const add = (bench: string, pts: Array<[number, number]>, face: number) => {
      const o = this.props[bench];
      if (!o || !o.visible) return;
      for (const [x, z] of pts) {
        const old = this.seats.find((s) => s.bench === bench && Math.abs(s.at.x - x) < 0.01 && Math.abs(s.at.z - z) < 0.01);
        seats.push({ at: new THREE.Vector3(x, 0, z), face, who: old?.who ?? null, bench });
      }
    };
    add("bench_1", [[-2.3, 1.7], [-1.6, 1.7]], Math.PI);
    add("bench_2", [[1.6, 1.7], [2.3, 1.7]], Math.PI);
    add("bench_3", [[-3.0, 0.1], [-3.0, 0.8]], Math.PI / 2);
    this.seats = seats;
  }

  // ---- the brew ------------------------------------------------------------------------------

  setFlame(on: boolean): void {
    this.flameOn = on;
    if (this.props.flame) this.props.flame.visible = on;
  }

  /** How full the pan is (0..1). */
  setFill(f: number): void {
    this.fill = f;
    if (this.brewMesh) {
      this.props.brew.visible = f > 0.01;
      this.props.brew.position.y = this.brewBaseY + f * 0.075;
    }
  }

  setBrewColor(c: string | THREE.Color): void {
    this.brewColor.set(c as THREE.ColorRepresentation);
    if (this.brewMesh) (this.brewMesh.material as THREE.MeshToonMaterial).color.copy(this.brewColor);
  }

  /** The boil: 0 cold, 1 rolling, over 1.05 it rises up the pan, over 1.2 it spills. */
  setBoil(b: number): void {
    this.boil = b;
    if (!this.foam || !this.brewMesh) return;
    const rise = Math.max(0, b - 0.85) / 0.4;
    this.foam.visible = b > 0.85;
    this.foam.scale.set(1 + Math.max(0, b - 1.15) * 1.6, 1 + rise * 1.5, 1 + Math.max(0, b - 1.15) * 1.6);
    const rim = new THREE.Box3().setFromObject(this.props.pan).max.y;
    this.foam.position.y = rim - 0.06 + Math.min(1.2, rise) * 0.07;
  }

  private puff(dt: number): void {
    const pan = this.props.pan;
    if (!pan) return;
    this.puffT -= dt;
    const want = this.fill > 0.05 ? (this.boil > 0.4 ? 0.08 : 0.35) : 99;
    if (this.puffT <= 0 && this.puffs.length < 18) {
      this.puffT = want;
      const box = new THREE.Box3().setFromObject(pan);
      const m = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false });
      m.userData.outlineParameters = { visible: false };
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.018 + Math.random() * 0.015, 8, 6), m);
      o.position.set((box.min.x + box.max.x) / 2 + (Math.random() - 0.5) * 0.2, box.max.y, (box.min.z + box.max.z) / 2 + (Math.random() - 0.5) * 0.2);
      this.scene.add(o);
      this.puffs.push({ o, t: 0, life: 0.9 + Math.random() * 0.6, v: new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.18 + this.boil * 0.15, 0.04 + (Math.random() - 0.5) * 0.05) });
    }
    for (const p of this.puffs) {
      p.t += dt;
      p.o.position.addScaledVector(p.v, dt);
      p.o.scale.setScalar(1 + p.t * 1.4);
      (p.o.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - p.t / p.life);
    }
    this.puffs = this.puffs.filter((p) => {
      if (p.t < p.life) return true;
      p.o.removeFromParent();
      p.o.geometry.dispose();
      (p.o.material as THREE.Material).dispose();
      return false;
    });
  }

  // ---- camera ------------------------------------------------------------------------------------

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    const tall = w / h < 0.6;
    // the chaiwala's eyes, over the pan, looking out at the customer; the scene sits in the top
    // part of the screen, above the brewing panel
    if (this.idle) {
      // the title: the stall from the street, a little to one side
      this.cam.fov = tall ? 50 : 40;
      this.cam.position.set(-2.4, 2.1, 5.2);
      this.cam.lookAt(0.15, 1.25, 0.4);
      this.cam.setViewOffset(w, h, 0, h * 0.2, w, h);
    } else {
      this.cam.fov = tall ? 46 : 38;
      this.cam.position.set(0, 2.35, -2.3);
      this.cam.lookAt(0, 1.12, 1.6);
      this.cam.setViewOffset(w, h, 0, h * (tall ? 0.19 : 0.15), w, h);
    }
    this.cam.updateProjectionMatrix();
  }

  /** Where a point in the scene is on the page (CSS px from the canvas's corner). */
  onPage(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.cam);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  headOnPage(p: Person): { x: number; y: number } {
    const head = p.bone("Head");
    const v = new THREE.Vector3();
    if (head) head.getWorldPosition(v);
    else v.copy(p.root.position).add(new THREE.Vector3(0, 1.5, 0));
    v.y += 0.55;
    return this.onPage(v);
  }

  // ---- people --------------------------------------------------------------------------------

  person(look: Look): Person {
    const p = new Person(this.base, look);
    p.root.scale.setScalar(1.55);
    this.scene.add(p.root);
    this.people.push(p);
    return p;
  }

  removePerson(p: Person): void {
    p.root.removeFromParent();
    this.people = this.people.filter((x) => x !== p);
    this.walks = this.walks.filter((w) => w.p !== p);
    this.queue = this.queue.filter((x) => x !== p);
    for (const s of this.seats) if (s.who === p) s.who = null;
  }

  walk(p: Person, to: THREE.Vector3, face: number, speed = 1.1, then?: () => void): void {
    this.walks = this.walks.filter((w) => w.p !== p);
    const from = p.root.position.clone();
    const secs = Math.max(0.2, from.distanceTo(to) / speed);
    this.walks.push({ p, from, to, t: 0, secs, face, then });
    p.play("walk", 0.2);
  }

  /** Line spots: the counter, then a line along the street to the right. */
  spot(i: number): THREE.Vector3 {
    if (i === 0) return new THREE.Vector3(0.05, 0, 1.05);
    return new THREE.Vector3(0.9 + 0.55 * i, 0, 1.55 + 0.35 * i);
  }

  /** A customer comes in from the street and joins the line. */
  arrive(look: Look): Person {
    const p = this.person(look);
    p.root.position.set(5.5, 0, 4.5 + Math.random());
    this.queue.push(p);
    this.reline();
    return p;
  }

  /** Everyone in the line steps up to their place. */
  reline(onFront?: () => void): void {
    this.queue.forEach((q, i) => {
      const to = this.spot(i);
      if (q.root.position.distanceTo(to) < 0.05) {
        if (i === 0) onFront?.();
        return;
      }
      this.walk(q, to, Math.PI, i === 0 ? 1.2 : 1.0, () => {
        q.play("idle");
        if (i === 0 && this.queue[0] === q) onFront?.();
      });
    });
  }

  get front(): Person | null {
    const p = this.queue[0];
    return p && p.root.position.distanceTo(this.spot(0)) < 0.08 ? p : null;
  }

  /** Puts a glass (or a clay cup) of chai in someone's hand. */
  handOver(p: Person, kulhad: boolean): void {
    const cup = new THREE.Group();
    const a = (kulhad ? this.props.kulhad_full : this.props.glass_full)?.clone(true);
    const b = (kulhad ? this.props.kulhad_tea : this.props.glass_tea)?.clone(true);
    for (const o of [a, b]) {
      if (!o) continue;
      o.visible = true;
      const box = new THREE.Box3().setFromObject(o);
      const c = box.getCenter(new THREE.Vector3());
      o.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
      cup.add(o);
    }
    const hand = p.bone("hold_r") ?? p.bone("hand_r");
    if (hand) {
      cup.scale.setScalar(1 / 1.55 / (p.look.width || 1));
      hand.add(cup);
    } else {
      cup.position.set(0.25, 1.1, 0.2);
      p.root.add(cup);
    }
    p.userData.cup = cup;
  }

  /** Served: they take their chai to a bench (if one is free) or off down the street, sipping. */
  leaveHappy(p: Person, mood: Mood, sipFor = 6, after?: () => void): void {
    this.queue = this.queue.filter((x) => x !== p);
    this.reline();
    const seat = this.seats.find((s) => !s.who);
    if (!seat) return this.leave(p, mood, after);
    seat.who = p;
    p.setMood(mood);
    this.walk(p, seat.at, seat.face, 1.1, () => {
      p.play("sit");
      setTimeout(() => {
        if (!this.people.includes(p)) return;
        p.play("sip");
        setTimeout(() => {
          if (!this.people.includes(p)) return;
          seat.who = null;
          this.leave(p, mood, after);
        }, sipFor * 1000);
      }, 900);
    });
  }

  /** They walk off down the street. */
  leave(p: Person, mood: Mood, after?: () => void): void {
    this.queue = this.queue.filter((x) => x !== p);
    for (const s of this.seats) if (s.who === p) s.who = null;
    p.setMood(mood);
    p.userData.leaving = true;
    const left = p.root.position.x < 0.5;
    this.walk(p, new THREE.Vector3(left ? -6.5 : -6.5, 0, 3.2 + Math.random()), -Math.PI / 2, 1.2, () => {
      this.removePerson(p);
      after?.();
    });
    this.reline();
  }

  step(dt: number): void {
    this.t += dt;
    for (const w of [...this.walks]) {
      w.t += dt;
      const k = Math.min(1, w.t / w.secs);
      w.p.root.position.lerpVectors(w.from, w.to, k);
      const dir = new THREE.Vector3().subVectors(w.to, w.from);
      const want = k < 1 && dir.lengthSq() > 1e-4 ? Math.atan2(dir.x, dir.z) : w.face;
      let d = want - w.p.root.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      w.p.root.rotation.y += d * Math.min(1, dt * 8);
      if (k >= 1) {
        this.walks = this.walks.filter((x) => x !== w);
        w.p.root.rotation.y = w.face;
        w.then?.();
      }
    }
    for (const p of this.people) p.update(dt);
    // the flame flickers; the brew trembles as it boils
    if (this.flameOn && this.props.flame) {
      const f = this.props.flame;
      f.userData.base ??= f.scale.clone();
      const b = f.userData.base as THREE.Vector3;
      f.scale.set(b.x, b.y * (0.85 + 0.3 * Math.abs(Math.sin(this.t * 23))), b.z);
    }
    if (this.brewMesh && this.boil > 0.3) this.props.brew.position.y = this.brewBaseY + this.fill * 0.075 + Math.sin(this.t * 30) * 0.002 * this.boil;
    this.puff(dt);
    this.effect.render(this.scene, this.cam);
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
  }
}

export { randomLook };
export type { Look, Mood };
