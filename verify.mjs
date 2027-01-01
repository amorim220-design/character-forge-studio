import assert from "node:assert/strict";
import fs from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// Remove texture references only from this in-memory validation copy.
const a = fs.readFileSync(process.argv[2]),
  n = a.readUInt32LE(12),
  j = JSON.parse(a.subarray(20, n + 20));
j.materials = j.materials.map(() => ({}));
delete j.images;
delete j.textures;
a.fill(32, 20, 20 + n);
a.write(JSON.stringify(j), 20);
const { scene, animations } = await new GLTFLoader().parseAsync(
  a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength),
  "",
);
const meta = scene.getObjectByName("ForgeRig").userData.forge;
assert(meta.mocap);
assert.equal(
  Object.values(meta.sources).filter((v) => v !== "reserva").length,
  5,
);
if (meta.profile === "sam") {
  assert.equal(scene.getObjectByName("Espada").parent.name, "MaoD");
  assert.equal(j.skins[0].joints.length, 36);
}
const mixer = new T.AnimationMixer(scene);
for (const c of animations.slice(0, 7)) {
  const flight = [],
    stance = [[], []],
    min = [],
    max = [];
  let maxStep = 0;
  for (const tr of c.tracks) {
    const k = tr.getValueSize(),
      vals = tr.values;
    assert(vals.every(Number.isFinite));
    if (k === 4) {
      const prev = new T.Quaternion().fromArray(vals);
      assert(
        prev.angleTo(new T.Quaternion().fromArray(vals, vals.length - 4)) <
          0.002,
      );
      for (let i = k; i < vals.length; i += k) {
        const q = new T.Quaternion().fromArray(vals, i);
        maxStep = Math.max(maxStep, prev.angleTo(q));
        prev.copy(q);
      }
    }
  }
  mixer.stopAllAction();
  mixer.clipAction(c).play();
  let mesh;
  scene.traverse((o) => {
    if (o.isSkinnedMesh) mesh = o;
  });
  const v = new T.Vector3(),
    attr = mesh.geometry.attributes.position;
  for (let i = 0; i < 80; i++) {
    mixer.setTime((i * c.duration) / 80);
    scene.updateMatrixWorld(true);
    let ground = Infinity,
      top = -Infinity;
    for (let k = 0; k < attr.count; k += 3) {
      mesh.getVertexPosition(k, v);
      ground = Math.min(ground, v.y);
      top = Math.max(top, v.y);
    }
    min.push(ground);
    max.push(top);
    if (ground > 0.005) flight.push(i);
    for (const [idx, name] of ["PeD", "PeE"].entries()) {
      const f = scene.getObjectByName(name).getWorldPosition(v);
      const u = (i / 80 + idx * 0.5) % 1;
      if (u < (c.name === "Corrida" ? 0.15 : 0.485))
        stance[idx].push(
          f.z +
            u *
              scene.getObjectByName("ForgeRig").userData.forge.distances[
                c.name
              ],
        );
    }
  }
  if (meta.profile === "sam") {
    assert(Math.min(...min) > -0.002, c.name + " atravessou o chão");
    if (c.name === "Caminhada" || c.name === "Corrida") {
      for (const samples of stance)
        assert(
          Math.max(...samples) - Math.min(...samples) < 0.001,
          "Apoio fora da tolerância",
        );
      assert(c.name === "Caminhada" ? flight.length === 0 : flight.length > 0);
    }
  }
  console.log(
    c.name,
    "max step",
    Math.round(maxStep * 57.3),
    "ground",
    Math.min(...min).toFixed(4),
    "high",
    Math.max(...max).toFixed(3),
    "air",
    flight.length,
    "stance drift",
    !["Corrida", "Caminhada"].includes(c.name)
      ? "n/a"
      : stance.map((s) => (Math.max(...s) - Math.min(...s)).toFixed(4)),
  );
}
