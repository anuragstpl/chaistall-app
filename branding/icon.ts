// App icon subject: the chai-wala, smiling, holding up a clay cup of chai with steam rising.
import * as THREE from "three";
import { INK, Person, loadModel, randomLook, toon } from "../src/cast";
import { num, q, seat, stage } from "./icon-kit";

const st = stage(INK, { pos: [0, 0.9, 2.1], at: [0, 0.82, 0], fov: 30 });
const [person, stall] = await Promise.all([loadModel("/models/person.glb"), loadModel("/models/stall.glb")]);
const look = randomLook(11, { skin: "#c58c63", hair: "hair_short", hairColor: "#1d1410", top: "top_short", topColor: "#f4efe3",
  bottom: "trousers", bottomColor: "#4b3b2f", extras: ["moustache"], extraColor: "#e88a3a", height: 1, width: 1 });
const p = new Person(person, look);
p.setMood("happy");
st.scene.add(p.root);
p.root.rotation.y = num("ry", 0.2);
p.play(q.get("clip") ?? "happy", 0.01);
p.mixer.update(0.02);
p.mixer.update(num("t", 0.3));
p.root.updateMatrixWorld(true);
// the cup stands upright in the hand, a little larger than life so it reads at icon size
const cup = new THREE.Group();
for (const n of ["kulhad_full", "kulhad_tea"]) {
  const o = stall.scene.getObjectByName(n)?.clone(true);
  if (o) { o.visible = true; cup.add(o); }
}
const c = seat(cup);
const hand = p.bone("hold_r") ?? p.bone("hand_r");
const at = new THREE.Vector3();
hand?.getWorldPosition(at);
c.position.copy(at).add(new THREE.Vector3(num("dx", -0.04), num("dy", -0.05), num("dz", 0.05)));
c.scale.setScalar(num("cups", 2.0));
st.scene.add(c);
// steam: three soft puffs drifting up from the cup
const box = new THREE.Box3().setFromObject(c);
const top = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
const steam = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 });
steam.userData.outlineParameters = { visible: false };
[[-0.022, 5], [0.018, 4]].forEach(([x0, n], i) => {
  const pts = Array.from({ length: n }, (_, k) => new THREE.Vector3(x0 + Math.sin(k * 1.9 + i * 2) * 0.016 - k * 0.01, 0.025 + k * 0.042, 0));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0075 * num("steam", 1), 8), steam);
  tube.position.copy(top);
  st.scene.add(tube);
});
void toon;
st.render();
