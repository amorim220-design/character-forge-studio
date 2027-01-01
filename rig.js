import { retarget, travelFor, sourceOf } from "./mocap.js";
import * as T from "three";
const V = (...v) => new T.Vector3(...v),
  clamp = (x, l = 0, h = 1) => Math.min(h, Math.max(l, x));
const smooth = (x, l, h) => T.MathUtils.smoothstep(x, l, h);
const { sin, cos, PI, abs } = Math;
// Work in units of body height. Bones are neutral in model space.
export function autorig(
  source,
  profile,
  hip = 0.49,
  shoulder = 0.735,
  edits = {},
  reserve = false,
) {
  const meshes = [];
  source.updateMatrixWorld(true);
  source.traverse((m) => {
    if (m.isMesh) meshes.push(m);
  });
  if (!meshes.length || meshes.some((m) => m.isInstancedMesh))
    throw Error("Use uma malha humanoide sem instâncias.");
  const box = new T.Box3().setFromObject(source, true),
    center = box.getCenter(V()),
    h = box.max.y - box.min.y;
  if (!(h > 0)) throw Error("Modelo sem altura.");
  const sam = profile === "sam",
    wide = profile === "wide",
    tee = profile === "tee";
  const root = new T.Group(),
    bones = [],
    pos = [];
  root.name = "ForgeRig";
  function bone(name, parent, x, y, z) {
    const b = new T.Bone(),
      p = edits[name] ? V(...edits[name]) : V(x, y, z);
    b.name = name;
    b.position.copy(p);
    if (parent >= 0) {
      b.position.sub(pos[parent]);
      bones[parent].add(b);
    } else root.add(b);
    pos.push(p);
    bones.push(b);
    return bones.length - 1;
  }
  const pelvis = bone("Quadril", -1, 0, hip, 0),
    sp = bone("Coluna", pelvis, 0, hip + 0.055, 0),
    ch = bone("Peito", sp, 0, shoulder - 0.105, 0),
    neck = bone("Pescoco", ch, 0, shoulder + 0.044, 0),
    head = bone("Cabeca", neck, 0, shoulder + 0.08, 0);
  const sides = [];
  for (const s of [-1, 1]) {
    const left = s > 0,
      suffix = left ? "E" : "D";
    const arm = bone(
      "Braco" + suffix,
      ch,
      s * (sam ? 0.127 : 0.106),
      shoulder,
      0,
    );
    const el = bone(
      "Cotovelo" + suffix,
      arm,
      s * (sam ? 0.17 : tee ? 0.278 : wide ? 0.218 : 0.14),
      shoulder - (tee ? 0 : wide ? 0.116 : 0.153),
      sam ? (left ? 0.052 : -0.048) : 0,
    );
    const hand = bone(
      "Mao" + suffix,
      el,
      s * (sam ? 0.197 : tee ? 0.43 : wide ? 0.33 : 0.16),
      shoulder - (tee ? 0 : wide ? 0.23 : 0.29),
      sam ? (left ? 0.087 : -0.016) : 0.015,
    );
    const tip = bone(
      "Dedos" + suffix,
      hand,
      s * (sam ? 0.2 : tee ? 0.5 : wide ? 0.38 : 0.16),
      shoulder - (tee ? 0 : wide ? 0.29 : 0.36),
      sam ? (left ? 0.102 : 0) : 0.02,
    );
    const thigh = bone(
      "Coxa" + suffix,
      pelvis,
      s * (sam ? 0.073 : 0.058),
      hip - 0.025,
      0,
    );
    const knee = bone(
      "Joelho" + suffix,
      thigh,
      s * (sam ? 0.118 : 0.064),
      hip * 0.49,
      sam ? (left ? 0.115 : -0.046) : 0.014,
    );
    const foot = bone(
      "Pe" + suffix,
      knee,
      s * (sam ? 0.154 : 0.068),
      0.064,
      sam ? (left ? 0.093 : -0.12) : 0,
    );
    const toe = bone(
      "Ponta" + suffix,
      foot,
      s * (sam ? 0.174 : 0.068),
      0.022,
      pos[foot].z + 0.063,
    );
    sides.push({ s, arm, el, hand, tip, thigh, knee, foot, toe });
  }
  // Secondary chains on the two scarf tails and tied hair of the sword profile.
  const chains = [];
  if (sam)
    for (const [label, parent, y, z] of [
      ["Faixa", ch, 0.773, -0.103],
      ["Pano", ch, 0.747, -0.108],
      ["Cabelo", head, 0.948, -0.039],
    ]) {
      const path = [];
      for (let i = 0; i < 5; i++) {
        path.push(
          bone(
            label + i,
            path.at(-1) ?? parent,
            0,
            y -
              i *
                (label === "Pano" ? 0.042 : label === "Cabelo" ? 0.018 : 0.011),
            z - i * (label === "Cabelo" ? 0.026 : 0.055),
          ),
        );
      }
      chains.push(path);
    }
  hip = pos[0].y;
  shoulder = (pos[sides[0].arm].y + pos[sides[1].arm].y) / 2;
  for (let i = 1; i < bones.length; i++)
    if (bones[i].position.length() < 0.008)
      throw Error("Separe as juntas que ficaram sobrepostas.");
  root.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  const norm = new T.Matrix4()
    .makeScale((sam ? -1 : 1) / h, 1 / h, (sam ? -1 : 1) / h)
    .multiply(
      new T.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z),
    );
  for (const m of meshes) {
    const g = m.geometry.clone();
    for (const key of ["position", "normal", "tangent", "uv", "uv1"]) {
      const a = g.attributes[key];
      if (!a) continue;
      const f = new T.Float32BufferAttribute(
        new Float32Array(a.count * a.itemSize),
        a.itemSize,
      );
      for (let i = 0; i < a.count; i++)
        for (let j = 0; j < a.itemSize; j++)
          f.setComponent(i, j, a.getComponent(i, j));
      g.setAttribute(key, f);
    }
    // Bake the visible pose into a copy before replacing an empty rig.
    if (m.isSkinnedMesh || m.morphTargetInfluences?.length) {
      const attr = g.attributes.position,
        v = V();
      for (let i = 0; i < attr.count; i++) {
        m.getVertexPosition(i, v);
        attr.setXYZ(i, v.x, v.y, v.z);
      }
      g.morphAttributes = {};
      g.deleteAttribute("skinIndex");
      g.deleteAttribute("skinWeight");
      g.deleteAttribute("tangent");
      g.computeVertexNormals();
    }
    g.applyMatrix4(norm.clone().multiply(m.matrixWorld));
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position,
      N = p.count;
    for (const side of sides) side.sole ??= [];
    const indices = new Uint16Array(N * 4),
      weights = new Float32Array(N * 4);
    // Weld UV seams for weight diffusion along actual triangle edges.
    const map = new Map(),
      ids = [],
      vertices = [],
      edges = [];
    for (let i = 0; i < N; i++) {
      const v = V().fromBufferAttribute(p, i),
        key = v.toArray().join(",");
      if (!map.has(key)) {
        map.set(key, vertices.length);
        vertices.push(v);
        edges.push(new Set());
      }
      ids.push(map.get(key));
    }
    for (let i = 0; i < (g.index?.count || N); i += 3)
      for (let j = 0; j < 3; j++) {
        const a = ids[g.index ? g.index.getX(i + j) : i + j],
          k = i + ((j + 1) % 3),
          b = ids[g.index ? g.index.getX(k) : k];
        edges[a].add(b);
        edges[b].add(a);
      }
    // Identify limbs through connected components below the shoulders.
    // This keeps the sword with the fist even where its hilt crosses the body.
    const region = new Int8Array(vertices.length);
    function flood(seed, top, label) {
      const queue = [seed];
      region[seed] = label;
      for (let k = 0; k < queue.length; k++) {
        for (const j of edges[queue[k]])
          if (!region[j] && vertices[j].y < top) {
            region[j] = label;
            queue.push(j);
          }
      }
    }
    if (sam) {
      for (const s of [-1, 1]) {
        const i = vertices.findIndex(
          (p) => p.x * s > 0.192 && p.y > 0.42 && p.y < 0.46 && abs(p.z) < 0.14,
        );
        if (i >= 0) flood(i, 0.605, s);
      }
    }
    const rigid = new Int16Array(vertices.length).fill(-1);
    const swordZone = new Uint8Array(vertices.length);
    const helmet = /helmet|elmo|capacete/i.test(m.name);
    const weapon = /sword|espada|katana|blade/i.test(m.name);
    const plate = /chestplate|peitoral|breastplate/i.test(m.name);
    const B = bones.length,
      L = vertices.length;
    let field = new Float32Array(B * L),
      next = new Float32Array(B * L);
    for (let i = 0; i < L; i++) {
      const v = vertices[i],
        { x, y, z } = v,
        a = abs(x),
        { arm, el, hand, thigh, knee, foot } = sides[+(x > 0)];
      if (y < 0.083) sides[+(x > 0)].sole.push(v);
      const w = (j, n) => (field[i * B + j] += n);
      const blade =
        region[i] === -1 &&
        (y < 0.405 ||
          z < -0.091 ||
          z > 0.025 ||
          abs(y - (0.398 - 0.51 * z)) < 0.022);
      const sheath =
        sam &&
        x > 0.073 &&
        z < -0.06 &&
        y < 0.51 &&
        abs(y - (0.49 + 0.53 * z)) < 0.045;
      const cloth =
        sam && ((z < -0.14 && y > 0.46) || (z < -0.085 && y > 0.832));
      if (helmet || plate || weapon)
        rigid[i] = helmet ? head : plate ? ch : sides[0].hand;
      if (sam) {
        if (region[i] === -1 && (z > 0.041 || (z < -0.058 && y < 0.49)))
          swordZone[i] = 1;
        if (swordZone[i] || (region[i] === -1 && y < 0.43))
          rigid[i] = sides[0].hand;
        else if (sheath) rigid[i] = pelvis;
        else if (y > 0.826 && z > -0.078) rigid[i] = head;
        else if (y > 0.631 && y < 0.736 && a < 0.086 && z > 0.04) rigid[i] = ch;
        else if (y > 0.652 && y < 0.727 && a > 0.155 && z > -0.07)
          rigid[i] = arm;
        else if (region[i] && y > 0.487 && y < 0.55) rigid[i] = el;
      }
      if (blade) {
        w(hand, 1);
        continue;
      }
      if (sheath) {
        w(pelvis, 1);
        continue;
      }
      if (cloth) {
        const hair = y > 0.828,
          chain = chains[hair ? 2 : y > 0.715 + 0.13 * z ? 0 : 1];
        const u = clamp(
          (-z - (hair ? 0.085 : 0.14)) / (hair ? 0.018 : 0.054),
          0,
          5,
        );
        const k = Math.floor(u);
        w(chain[k - 1] ?? (hair ? head : ch), 1 - (u - k));
        if (k < 5) w(chain[k], u - k);
        continue;
      }

      const cut = sam ? (y < 0.53 ? 0.149 : 0.119) : 0.102;
      let aw =
        smooth(a, cut - 0.012, cut + 0.012) *
        smooth(
          y,
          shoulder - (tee ? 0.11 : 0.39),
          shoulder - (tee ? 0.07 : 0.34),
        ) *
        (1 - smooth(y, shoulder + 0.03, shoulder + 0.087));
      if (sam && y < 0.605) aw = region[i] ? 1 : 0;
      if (aw) {
        const axis = pos[hand].clone().sub(pos[arm]).normalize(),
          u = v.clone().sub(pos[arm]).dot(axis);
        const bend = smooth(
          u,
          pos[arm].distanceTo(pos[el]) - 0.044,
          pos[arm].distanceTo(pos[el]) + 0.044,
        );
        const grip = smooth(
          u,
          pos[arm].distanceTo(pos[hand]) - 0.032,
          pos[arm].distanceTo(pos[hand]) + 0.023,
        );
        w(arm, aw * (1 - bend));
        w(el, aw * bend * (1 - grip));
        w(hand, aw * bend * grip);
      }
      const high = smooth(y, hip - 0.01, hip + 0.115),
        chest = smooth(y, shoulder - 0.15, shoulder - 0.04);
      const cranial = smooth(y, pos[neck].y - 0.025, pos[neck].y + 0.07),
        face = smooth(y, shoulder + 0.06, shoulder + 0.112);
      const body = 1 - aw;
      const lower = body * (1 - high),
        upper = body * high;
      w(sp, upper * (1 - chest));
      w(ch, upper * chest * (1 - cranial));
      w(neck, upper * chest * cranial * (1 - face));
      w(head, upper * chest * cranial * face);
      const leg = lower * (1 - smooth(y, hip - 0.17, hip));
      w(pelvis, lower - leg);
      const side =
        (sam ? x + 0.41 * z : x) -
        (pos[sides[0].knee].x + pos[sides[1].knee].x) * 0.45;
      const share = smooth(side, -0.03, 0.03);
      for (const l of sides) {
        const q = leg * (l.s > 0 ? share : 1 - share),
          k = smooth(y, pos[l.knee].y - 0.055, pos[l.knee].y + 0.055),
          ank = smooth(y, pos[l.foot].y - 0.02, pos[l.foot].y + 0.036);
        w(l.thigh, q * k);
        w(l.knee, q * (1 - k) * ank);
        w(l.foot, q * (1 - k) * (1 - ank));
      }
    }
    const neighbors = edges.map((e) => Array.from(e));
    for (let r = 0; r < 24; r++) {
      for (let i = 0; i < L; i++) {
        const adj = neighbors[i],
          base = i * B;
        for (let j = 0; j < B; j++) {
          let sum = field[base + j] * 2;
          for (let k = 0; k < adj.length; k++) sum += field[adj[k] * B + j];
          next[base + j] = sum / (adj.length + 2);
        }
      }
      [field, next] = [next, field];
    }
    for (let i = 0; i < N; i++) {
      const start = i * 4;
      if (rigid[ids[i]] >= 0) {
        indices[start] = rigid[ids[i]];
        weights[start] = 1;
        continue;
      }
      for (let j = 0; j < B; j++) {
        const val = field[ids[i] * B + j];
        if (val <= weights[start + 3]) continue;
        let k = start + 3;
        while (k > start && val > weights[k - 1]) {
          weights[k] = weights[k - 1];
          indices[k] = indices[k - 1];
          k--;
        }
        weights[k] = val;
        indices[k] = j;
      }
    }
    // Split the exposed blade and hilt from the fused fist. Keep every source face.
    if ((sam || weapon) && !Array.isArray(m.material)) {
      const body = [],
        blade = [],
        count = g.index?.count ?? N;
      for (let k = 0; k < count; k += 3) {
        const tri = [0, 1, 2].map((j) =>
          g.index ? g.index.getX(k + j) : k + j,
        );
        if (weapon || tri.some((i) => swordZone[ids[i]])) {
          for (const i of tri) {
            indices[i * 4] = sides[0].hand;
            indices.fill(0, i * 4 + 1, i * 4 + 4);
            weights.fill(0, i * 4, i * 4 + 4);
            weights[i * 4] = 1;
          }
          blade.push(...tri);
        } else body.push(...tri);
      }
      if (blade.length) {
        const geo = new T.BufferGeometry();
        const used = [...new Set(blade)],
          remap = new Map(used.map((v, i) => [v, i]));
        for (const key of [
          "position",
          "normal",
          "tangent",
          "uv",
          "uv1",
          "color",
        ]) {
          const attr = g.getAttribute(key);
          if (!attr) continue;
          const values = new Float32Array(used.length * attr.itemSize);
          used.forEach((idx, i) => {
            for (let c = 0; c < attr.itemSize; c++)
              values[i * attr.itemSize + c] = attr.getComponent(idx, c);
          });
          geo.setAttribute(key, new T.BufferAttribute(values, attr.itemSize));
        }
        geo.setIndex(blade.map((i) => remap.get(i)));
        geo.translate(...pos[sides[0].hand].clone().negate().toArray());
        const sword = new T.Mesh(geo, m.material);
        sword.name = "Espada";
        bones[sides[0].hand].add(sword);
        if (!body.length) continue;
        g.setIndex(body);
        g.clearGroups();
      }
    }
    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
    const mesh = new T.SkinnedMesh(g, m.material);
    mesh.name = "Personagem" + root.children.length;
    mesh.frustumCulled = false;
    mesh.normalizeSkinWeights();
    root.add(mesh);
    mesh.bind(skeleton, new T.Matrix4());
  }
  const fallback = makeClips(bones, pos, sides, profile, chains);
  const clips = reserve
    ? fallback
    : retarget(bones, pos, sides, fallback, profile);
  root.userData.forge = {
    version: "0.4",
    profile,
    hip,
    mocap: !reserve,
    distances: Object.fromEntries(
      clips.map((c) => [c.name, reserve ? 0 : travelFor(c.name, hip)]),
    ),
    sources: reserve
      ? {}
      : Object.fromEntries(
          clips.map((c) => [c.name, sourceOf(c.name) || "reserva"]),
        ),
  };
  return {
    root,
    clips,
    skeleton,
    bindPoints: Object.fromEntries(
      bones.map((b, i) => [b.name, pos[i].toArray()]),
    ),
  };
}
function makeClips(bones, pos, sides, profile, chains) {
  const sam = profile === "sam",
    drop = profile === "tee" ? 1.32 : profile === "wide" ? 0.57 : 0;
  function clip(name, duration, kind) {
    const frames = 80,
      times = [],
      rot = bones.map(() => []),
      translations = [];
    for (let i = 0; i <= frames; i++) {
      const t = i / frames,
        a = t * 2 * PI,
        walk = kind === "walk",
        run = kind === "run",
        moving = run || walk;
      const pulse = (u, w) =>
        abs(t - u) < w ? 0.5 + 0.5 * cos((PI * (t - u)) / w) : 0;
      const ease = (l, h) => smooth(t, l, h);
      const jump =
        kind === "jump"
          ? 4 * clamp((t - 0.19) / 0.56) * (1 - clamp((t - 0.19) / 0.56))
          : 0;
      const squat =
        kind === "jump"
          ? pulse(0.115, 0.115) + 0.89 * pulse(0.807, 0.115)
          : kind === "guard"
            ? 0.85
            : 0;
      const cut = kind === "cut" ? ease(0.282, 0.442) - ease(0.575, 0.945) : 0;
      const wind = kind === "cut" ? ease(0, 0.245) - ease(0.282, 0.415) : 0;
      const wrist = kind === "cut" ? ease(0.34, 0.47) - ease(0.57, 0.91) : 0;
      const hit = kind === "hit" ? ease(0.025, 0.178) - ease(0.2, 0.82) : 0,
        guard = kind === "guard" ? 1 : 0;
      const breath = sin(a) * (moving ? 0.009 : 0.027),
        cycle = (2 * t) % 1;
      const sway = moving ? (run ? 0.009 : 0.018) * sin(a) : 0;
      const drive = run ? 0.28 : walk ? 0.09 : 0;
      const twist =
        (moving ? (run ? 0.195 : 0.135) * cos(a - 0.24) : 0) +
        0.4 * wind -
        0.54 * cut;
      const q = bones.map(() => new T.Quaternion());
      function turn(j, x = 0, y = 0, z = 0) {
        q[j].setFromEuler(new T.Euler(x, y, z, "YXZ"));
      }
      const liftBody = run
        ? -0.066 + 0.047 * (1 - cos(2 * PI * (cycle - 0.29))) * 0.5
        : walk
          ? -0.031 + 0.023 * (1 - cos(2 * PI * (cycle + 0.02))) * 0.5
          : 0;
      let height =
        pos[0].y +
        liftBody -
        0.052 * squat +
        0.14 * jump -
        0.023 * wind -
        0.046 * cut -
        0.035 * hit;
      const shift = 0.049 * cut - 0.026 * wind - 0.032 * hit;
      turn(0, 0, moving ? 0 : -twist * 0.23);
      turn(
        1,
        drive +
          0.23 * squat -
          0.24 * hit +
          0.22 * cut -
          0.085 * wind +
          0.115 * jump,
        twist * 0.63,
        -sway * 1.8,
      );
      turn(
        2,
        breath + 0.11 * hit + 0.075 * wind,
        twist * 0.46 + 0.026 * sin(a),
        sway,
      );
      turn(3, -0.14 * squat - 0.54 * drive - 0.1 * cut, -twist * 0.68);
      turn(4, -breath + 0.19 * hit - 0.16 * drive - 0.08 * cut, -twist * 0.28);
      chains.forEach((chain, c) =>
        chain.forEach((j, k) => {
          const lag = (k + 1) * 0.47 + c * 0.8;
          const wave = sin(a * (moving ? 2 : 1) - lag);
          const impulse =
            kind === "cut"
              ? pulse(0.51 + k * 0.038, 0.16) - pulse(0.3 + k * 0.036, 0.145)
              : 0;
          turn(
            j,
            (c === 2 ? 0.6 : 1) *
              ((run ? 0.09 : walk ? 0.047 : 0.025) * wave +
                0.097 * impulse +
                0.034 * jump +
                (c === 1 && run ? 0.078 : 0)),
            0.042 * cos(a - lag),
            0.025 * wave,
          );
        }),
      );
      for (const { s, arm, el, hand, thigh, knee, foot } of sides) {
        const right = s < 0,
          u = (t + (right ? 0.5 : 0)) % 1;
        const swing = moving ? (run ? 0.79 : 0.39) * cos(2 * PI * u - 0.25) : 0;
        const raise = right
          ? 0.98 * wind + 0.86 * cut
          : 0.42 * cut - 0.18 * wind;
        turn(
          arm,
          swing -
            raise -
            0.64 * guard -
            0.56 * jump -
            0.21 * hit +
            breath +
            (run ? 0.12 : 0),
          right ? -0.42 * cut : 0,
          s *
            (-drop +
              0.062 +
              0.24 * jump +
              0.18 * hit +
              0.13 * guard +
              0.19 * wind),
        );
        const elbow = run
          ? 1.03 - 0.23 * cos(2 * PI * u - 0.6)
          : walk
            ? 0.325 - 0.123 * cos(2 * PI * u - 0.54)
            : 0;
        turn(
          el,
          -0.12 -
            elbow -
            guard * 1.01 -
            0.39 * jump -
            (right ? 1.12 * wind + 0.12 * cut : 0.85 * cut) -
            0.46 * hit,
        );
        turn(
          hand,
          right
            ? 0.86 * wrist - 0.47 * wind + (run ? 0.32 - 0.23 * swing : 0)
            : 0.07 * sin(a),
        );
        const segment = (p, b) => [
          Math.hypot(p.y - b.y, b.z - p.z),
          Math.atan2(p.z - b.z, p.y - b.y),
        ];
        const [l1, r1] = segment(pos[thigh], pos[knee]),
          [l2, r2] = segment(pos[knee], pos[foot]);
        let reach = pos[foot].z - shift,
          up = 0,
          pitch = 0;
        if (moving) {
          // Linear stance in treadmill space. Cubic recovery preserves toe-off velocity.
          const contact = run ? 0.36 : 0.58,
            half = run ? 0.146 : 0.116;
          const v = clamp((u - contact) / (1 - contact));
          const slope = (-2 * half * (1 - contact)) / contact;
          reach =
            u <= contact
              ? half - (2 * half * u) / contact
              : -half +
                2 * half * v * v * (3 - 2 * v) +
                slope * v * (1 - v) * (1 - 2 * v);
          const arc = sin(PI * v) ** 2;
          up = (run ? 0.154 : 0.057) * arc * (1 + 0.53 * cos(PI * v));
          pitch =
            (run ? 0.89 : 0.51) * arc * (1 + 0.84 * cos(PI * v)) -
            0.11 * sin(PI * v) ** 2 * v;
          if (run)
            up += 0.027 * (smooth(u, 0.32, 0.44) - smooth(u, 0.46, 0.62));
          up += 0.083 * Math.max(0, sin(pitch));
        } else if (jump) {
          reach += jump * (right ? 0.096 : -0.105);
          up = (0.14 + (right ? 0.131 : 0.079)) * jump;
          pitch = 0.37 * jump;
        }
        const down = height + pos[thigh].y - pos[0].y - pos[foot].y - up;
        const bend = Math.acos(
          clamp(
            (down * down + reach * reach - l1 * l1 - l2 * l2) / (2 * l1 * l2),
            -1,
            1,
          ),
        );
        const angle =
          Math.atan2(-reach, down) -
          Math.atan2(l2 * sin(bend), l1 + l2 * cos(bend));
        const upper = angle - r1,
          lower = bend + r1 - r2;
        turn(thigh, upper);
        turn(knee, lower);
        turn(foot, pitch - upper - lower);
      }
      times.push(t * duration);
      translations.push(sway, height, shift);
      q.forEach((v, j) => rot[j].push(...v.toArray()));
    }
    const tracks = bones.map(
      (b, j) =>
        new T.QuaternionKeyframeTrack(b.name + ".quaternion", times, rot[j]),
    );
    tracks.push(
      new T.VectorKeyframeTrack(
        bones[0].name + ".position",
        times,
        translations,
      ),
    );
    return new T.AnimationClip(name, duration, tracks);
  }
  return [
    ["Respiração", 3.2, "idle"],
    ["Caminhada", 1.12, "walk"],
    ["Corrida", 0.72, "run"],
    ["Salto", 1.24, "jump"],
    ["Ataque", 1.08, "cut"],
    ["Defesa", 2, "guard"],
    ["Impacto", 0.94, "hit"],
  ].map((args) => clip(...args));
}
