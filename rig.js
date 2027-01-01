import * as T from "three";
const V = (...v) => new T.Vector3(...v),
  clamp = (x, l = 0, h = 1) => Math.min(h, Math.max(l, x));
const smooth = (x, l, h) => T.MathUtils.smoothstep(x, l, h);
const { sin, cos, PI, abs } = Math;
// Work in units of body height. Bones are neutral in model space.
export function autorig(source, profile, hip = 0.49, shoulder = 0.735) {
  const meshes = [];
  source.updateMatrixWorld(true);
  source.traverse((m) => {
    if (m.isMesh) meshes.push(m);
  });
  if (!meshes.length || meshes.some(m => m.isInstancedMesh))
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
      p = V(x, y, z);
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
      const attr = g.attributes.position, v = V();
      for (let i=0; i<attr.count; i++) {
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
    const B = bones.length,
      L = vertices.length;
    let field = new Float32Array(B * L),
      next = new Float32Array(B * L);
    for (let i = 0; i < L; i++) {
      const v = vertices[i],
        { x, y, z } = v,
        a = abs(x),
        { arm, el, hand, thigh, knee, foot } = sides[+(x > 0)];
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
      const cloth = sam && z < -0.145 && y > 0.46;
      if (blade) {
        w(hand, 1);
        continue;
      }
      if (sheath) {
        w(pelvis, 1);
        continue;
      }
      if (cloth) {
        w(ch, 1);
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
      const cranial = smooth(y, shoulder + 0.02, shoulder + 0.115),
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
      const side = sam ? x + 0.41 * z : x;
      const share = smooth(side, -0.03, 0.03);
      for (const l of sides) {
        const q = leg * (l.s > 0 ? share : 1 - share),
          k = smooth(y, hip * 0.49 - 0.055, hip * 0.49 + 0.055),
          ank = smooth(y, 0.044, 0.1);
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
    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
    const mesh = new T.SkinnedMesh(g, m.material);
    mesh.name = "Personagem" + root.children.length;
    mesh.frustumCulled = false;
    mesh.normalizeSkinWeights();
    root.add(mesh);
    mesh.bind(skeleton, new T.Matrix4());
  }
  return { root, clips: makeClips(bones, pos, sides, profile), skeleton };
}
function makeClips(bones, pos, sides, profile) {
  const sam = profile === "sam",
    drop = profile === "tee" ? 1.32 : profile === "wide" ? 0.57 : 0;
  function clip(name, duration, kind) {
    const frames = 48,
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
      const jump =
        kind === "jump" ? Math.max(0, sin(PI * clamp((t - 0.22) / 0.54))) : 0;
      const squat =
        kind === "jump"
          ? pulse(0.15, 0.15) + pulse(0.82, 0.17)
          : kind === "guard"
            ? 1
            : 0;
      const cut = kind === "cut" ? pulse(0.45, 0.31) : 0,
        wind = kind === "cut" ? pulse(0.19, 0.18) : 0;
      const hit = kind === "hit" ? pulse(0.32, 0.3) : 0,
        guard = kind === "guard" ? 1 : 0;
      const breath = sin(a) * 0.028;
      const q = bones.map(() => new T.Quaternion());
      function turn(j, x = 0, y = 0, z = 0) {
        q[j].setFromEuler(new T.Euler(x, y, z, "YXZ"));
      }
      let height = pos[0].y - 0.05 * squat + 0.14 * jump;
      const twist = (moving ? 0.1 * cos(a) : 0) + 0.36 * wind - 0.5 * cut;
      turn(0, 0, -twist * 0.32);
      turn(
        1,
        (run ? 0.25 : walk ? 0.085 : 0) +
          0.25 * squat -
          0.27 * hit +
          0.13 * cut,
        twist * 0.75,
      );
      turn(2, breath - 0.06 * jump + 0.1 * hit, twist * 0.65 + 0.04 * sin(a));
      turn(3, -0.08 * squat - 0.15 * +run, -twist * 0.6);
      turn(4, -breath + 0.13 * hit, -twist * 0.25);
      for (const { s, arm, el, hand, thigh, knee, foot } of sides) {
        const right = s < 0,
          stride = s * cos(a),
          lift = Math.max(0, -s * sin(a));
        const swing = moving ? (run ? 0.68 : 0.42) * stride : 0;
        const raise = right ? 1.04 * wind + 0.74 * cut : 0.55 * cut;
        turn(
          arm,
          swing - raise - 0.58 * guard - 0.54 * jump - 0.12 * hit + breath,
          right ? -0.44 * cut : 0,
          s *
            (-drop +
              0.055 +
              0.2 * jump +
              0.22 * hit +
              0.17 * guard +
              0.18 * wind),
        );
        turn(
          el,
          -0.11 -
            (run ? 0.95 : walk ? 0.3 : 0) -
            guard * 1.05 -
            0.32 * jump -
            (right ? 1.14 * wind + 0.18 * cut : 0.74 * cut) -
            0.53 * hit,
        );
        turn(hand, right ? 0.7 * cut - 0.42 * wind : 0);
        let upper = -0.37 * squat - (right ? 0.85 : 0.39) * jump,
          lower = 0.83 * squat + 1.12 * jump,
          ankle = -0.46 * squat + 0.25 * jump;
        if (moving) {
          // Solve the two-link chain in the sagittal plane, keeping stance feet level.
          const segment = (p, b) => [
            Math.hypot(p.y - b.y, b.z - p.z),
            Math.atan2(p.z - b.z, p.y - b.y),
          ];
          const [l1, r1] = segment(pos[thigh], pos[knee]),
            [l2, r2] = segment(pos[knee], pos[foot]);
          const reach = (run ? 0.183 : 0.119) * stride,
            up = (run ? 0.139 : 0.08) * lift ** 2;
          const strideHeight = Math.sqrt(
            Math.max(
              0.001,
              (pos[0].y - (sam ? 0.081 : 0.096)) ** 2 - reach ** 2,
            ),
          );
          const down = Math.min(l1 + l2 - 0.002, strideHeight) - up;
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
          upper = angle - r1;
          lower = bend + r1 - r2;
          ankle = -upper - lower + 0.39 * lift;
          height =
            pos[0].y -
            pos[thigh].y +
            pos[foot].y +
            strideHeight +
            (run ? 0.018 : 0) * sin(a) ** 2;
        }
        turn(thigh, upper);
        turn(knee, lower);
        turn(foot, ankle);
      }
      times.push(t * duration);
      translations.push(0, height, 0);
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
