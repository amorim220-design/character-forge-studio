// CMU Graphics Lab, converted to BVH by Bruce Hahne. Source frame windows in captures.json.
import * as T from "three";
import takes from "./captures.json";
const V = (...v) => new T.Vector3(...v),
  Q = () => new T.Quaternion();
const minus = (a, b) => a.clone().sub(b),
  dir = (a, b) => minus(b, a).normalize();
const { clamp, smoothstep } = T.MathUtils;
const names = ["Caminhada", "Corrida", "Salto", "Respiração", "Ataque"];
export const sourceOf = (name) => takes[names.indexOf(name)]?.id;
function decode({ raw }) {
  const a = new Int16Array(
    Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)).buffer,
  );
  return Array.from({ length: a.length / 63 }, (_, i) =>
    Array.from({ length: 21 }, (_, j) =>
      V()
        .fromArray(a, i * 63 + j * 3)
        .multiplyScalar(0.001),
    ),
  );
}
function frame(across, up) {
  const z = across.clone().cross(up).normalize(),
    x = up.clone().cross(z).normalize();
  return Q().setFromRotationMatrix(
    new T.Matrix4().makeBasis(x, up.normalize(), z),
  );
}
function align(a, b) {
  return Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
}
const blend = (q, w) => Q().slerp(q, w);
const down = V(0, -1, 0);
const rotationX = (x) => Q().setFromAxisAngle(V(1, 0, 0), x);
export function retarget(bones, pos, sides, base, profile) {
  const sam = profile === "sam";
  const scale = pos[0].y / 0.49;
  const clips = takes.map((take, index) => {
    const data = decode(take),
      count = data.length - 1,
      sec = (take.end - take.start) / 120;
    const run = index === 1,
      moving = index < 2,
      jump = index === 2,
      idle = index === 3,
      sword = index === 4;
    const stride = take.distance * (run ? 0.023 : 0.0235) * scale;
    const baseline = [17.12, 18.05, 17.78, 14.7, 17.27][index];
    const factor = scale * (idle ? 0.029 : 0.024);
    const times = [],
      translations = [],
      rot = bones.map(() => []);
    const restY = pos[0].y;
    const avg = data
      .reduce((v, p) => v.add(p[0]), V())
      .multiplyScalar(1 / data.length);
    const meanZ = sides.map(
      (l, i) => data.reduce((v, p) => v + p[7 + i * 8].z, 0) / data.length,
    );
    for (let f = 0; f <= count; f++) {
      const p = data[f],
        t = f / count;
      const pelvis = frame(minus(p[13], p[5]), V(0, 1, 0));
      const torso = frame(minus(p[17], p[9]), minus(p[3], p[0]));
      const q = bones.map(() => Q());
      q[0] = blend(pelvis, sword ? 0.58 : 0.79);
      const body = blend(torso, sword ? 0.83 : 0.93);
      const spine = q[0].clone().invert().multiply(body);
      q[1] = blend(spine, 0.53);
      q[2] = q[1].clone().invert().multiply(spine);
      const look = align(V(0, 1, 0), minus(p[4], p[3]));
      q[3] = blend(body.clone().invert().multiply(blend(look, 0.45)), 0.59);
      q[4] = blend(q[3], 0.42);
      const root = V(
        (p[0].x - avg.x) * factor,
        restY +
          (p[0].y - baseline) * factor -
          (run ? 0.038 : moving ? 0.021 : jump ? 0.016 : 0.012),
        (p[0].z - avg.z) * factor,
      );
      const legs = [];
      for (const [side, l] of sides.entries()) {
        const { s, arm, el, hand, thigh, knee, foot } = l,
          j = 5 + side * 8;
        // Infer the elbow plane from the captured upper arm and forearm.
        const upper = dir(p[j + 4], p[j + 5]),
          fore = dir(p[j + 5], p[j + 6]);
        upper.x = upper.x * 0.73 + s * 0.17;
        upper.normalize();
        const restUpper = dir(pos[arm], pos[el]),
          restFore = dir(pos[el], pos[hand]);
        const invBody = body.clone().invert();
        const aim = upper.clone().applyQuaternion(invBody);
        const drop = align(restUpper, down);
        const local = align(down, aim).multiply(drop);
        q[arm] = local;
        const armWorld = body.clone().multiply(local);
        const localFore = fore
          .clone()
          .applyQuaternion(armWorld.clone().invert());
        q[el] = align(restFore, localFore);
        const elbowWorld = armWorld.clone().multiply(q[el]);
        // The blade points along +Z in the authored bind pose.
        const finger = dir(p[j + 6], p[j + 7]);
        const angle = Math.atan2(-fore.z, -fore.y);
        const pitch = Math.atan2(-finger.y, Math.max(0.15, finger.z));
        const targetAngle = sword
          ? pitch * 0.87 - 0.23
          : clamp(angle * 0.27 + 0.24, -0.66, 0.54);
        const target = rotationX(targetAngle).multiply(
          Q().setFromAxisAngle(V(0, 1, 0), sword ? finger.x * 0.73 : 0.06 * s),
        );
        q[hand] = elbowWorld.invert().multiply(target);
        if (!sam || s > 0) q[hand] = blend(q[hand], 0.21);
        const ankle = p[j + 2],
          toe = p[j + 3];
        const a = minus(pos[knee], pos[thigh]),
          b = minus(pos[foot], pos[knee]);
        const A = a.length(),
          B = b.length();
        const origin = minus(pos[thigh], pos[0]).applyQuaternion(q[0]);
        let x = s * (sam ? 0.13 : 0.074),
          z = meanZ[side] * factor,
          y = pos[foot].y,
          tilt = 0;
        if (moving) {
          const u = (t + (side ? 0.5 : 0)) % 1,
            hold = run ? 0.17 : 0.5;
          const forward = run ? 0.058 : 0.145;
          const lock =
            1 - smoothstep(u, hold, hold + 0.111) + smoothstep(u, 0.885, 1);
          const support = forward * scale - stride * (u > 0.885 ? u - 1 : u);
          z = T.MathUtils.lerp(ankle.z * factor, support, lock);
          x += clamp((ankle.x - s * 1.4) * 0.007, -0.023, 0.023) * (1 - lock);
          const floor = run ? 1.58 : 1.37;
          tilt =
            clamp(
              Math.atan2(ankle.y - toe.y, Math.max(0.28, toe.z - ankle.z)) -
                0.27,
              -0.24,
              1.05,
            ) *
            (1 - lock);
          y +=
            Math.max(
              0,
              (ankle.y - floor) * factor,
              Math.sin(tilt) * 0.108 * scale,
              -Math.sin(tilt) * 0.041 * scale,
            ) *
            (1 - lock);
        } else if (jump) {
          const air =
            smoothstep(t, 0.365, 0.428) * (1 - smoothstep(t, 0.565, 0.639));
          y += Math.max(0, ankle.y - 1.54) * factor * air;
          tilt = 0.32 * air;
          z += air * (ankle.z * factor - z);
        }
        if (!moving) z = clamp(z, -0.108, 0.108);
        // Contact clearance from the actual heel and toe vertices of the target.
        if (tilt !== 0) {
          let safe = 0;
          for (const v of l.sole)
            safe = Math.max(
              safe,
              Math.sin(tilt) * (v.z - pos[foot].z) -
                Math.cos(tilt) * (v.y - pos[foot].y),
            );
          y = Math.max(y, safe + 0.00035);
        }
        const targetFoot = V(x, y, z);
        const dx = x - origin.x - root.x,
          dz = z - origin.z - root.z;
        const ceiling =
          y -
          origin.y +
          Math.sqrt(Math.max(0.001, (A + B - 0.0015) ** 2 - dx * dx - dz * dz));
        root.y = Math.min(root.y, ceiling);
        legs.push({
          thigh,
          knee,
          foot,
          origin,
          a,
          b,
          A,
          B,
          targetFoot,
          tilt,
          s,
          j,
        });
      }
      for (const {
        thigh,
        knee,
        foot,
        origin,
        a,
        b,
        A,
        B,
        targetFoot,
        tilt,
        s,
        j,
      } of legs) {
        const delta = targetFoot.sub(origin).sub(root),
          len = clamp(
            delta.length(),
            Math.abs(A - B) + 0.00001,
            A + B - 0.00001,
          );
        const n = delta.normalize(),
          along = (A * A - B * B + len * len) / (2 * len);
        const pole = V(
          clamp((p[j + 1].x - p[j].x) * 0.09, -0.18, 0.18) + s * 0.08,
          0,
          1,
        );
        pole.addScaledVector(n, -pole.dot(n)).normalize();
        const femur = n
          .clone()
          .multiplyScalar(along)
          .addScaledVector(pole, Math.sqrt(Math.max(0, A * A - along * along)));
        const shin = n.clone().multiplyScalar(len).sub(femur);
        const worldThigh = align(a, femur),
          worldKnee = align(b, shin);
        q[thigh] = q[0].clone().invert().multiply(worldThigh);
        q[knee] = worldThigh.invert().multiply(worldKnee);
        q[foot] = worldKnee.invert().multiply(rotationX(tilt));
      }
      times.push(t * sec);
      translations.push(...root.toArray());
      q.forEach((quat, j) => {
        const ar = rot[j];
        if (ar.length && quat.dot(Q().fromArray(ar, ar.length - 4)) < 0)
          quat.set(-quat.x, -quat.y, -quat.z, -quat.w);
        ar.push(...quat.toArray());
      });
    }
    const tracks = bones.map(
      (b, i) =>
        new T.QuaternionKeyframeTrack(b.name + ".quaternion", times, rot[i]),
    );
    tracks.push(
      new T.VectorKeyframeTrack("Quadril.position", times, translations),
    );
    // Preserve accessory follow-through as a secondary layer only.
    const reserve = base.find((b) => b.name === names[index]);
    for (let i = 21; i < bones.length; i++)
      tracks[i] = reserve.tracks[i].clone().scale(sec / reserve.duration);
    const clip = new T.AnimationClip(names[index], sec, tracks);
    return clip;
  });
  return clips.concat(base.filter((c) => !names.includes(c.name)));
}
export function travelFor(name, height) {
  const i = names.indexOf(name);
  return i < 0
    ? 0
    : (takes[i].distance * (i === 1 ? 0.023 : 0.0235) * height) / 0.49;
}
