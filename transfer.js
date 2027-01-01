import * as T from "three";
import { PoseLandmarker } from "@mediapipe/tasks-vision";
const V = T.Vector3,
  Q = T.Quaternion;
const pairs = [
  ["BracoE", "CotoveloE", 11, 13],
  ["CotoveloE", "MaoE", 13, 15],
  ["BracoD", "CotoveloD", 12, 14],
  ["CotoveloD", "MaoD", 14, 16],
  ["CoxaE", "JoelhoE", 23, 25],
  ["JoelhoE", "PeE", 25, 27],
  ["CoxaD", "JoelhoD", 24, 26],
  ["JoelhoD", "PeD", 26, 28],
];
const names = [
  "Quadril",
  "Coluna",
  "Peito",
  "Pescoco",
  "Cabeca",
  ...pairs.map((p) => p[0]),
  "MaoE",
  "MaoD",
  "PeE",
  "PeD",
];
const node = (root, n) => root.getObjectByName(n);
function fromFrames(label, frames) {
  const times = frames.map((f) => f.t);
  const tracks = Object.keys(frames[0].pose).map(
    (name) =>
      new T.QuaternionKeyframeTrack(
        name + ".quaternion",
        times,
        frames.flatMap((f) => f.pose[name].toArray()),
      ),
  );
  return new T.AnimationClip(label, times.at(-1), tracks);
}
function worldToRig(target, points, prev) {
  const mid = (a, b) => points[a].clone().lerp(points[b], 0.5);
  const up = mid(11, 12).sub(mid(23, 24)).normalize();
  const across = points[11].clone().sub(points[12]).normalize();
  const front = new V().crossVectors(across, up).normalize();
  across.crossVectors(up, front).normalize();
  const chest = new Q().setFromRotationMatrix(
    new T.Matrix4().makeBasis(across, up, front),
  );
  const pose = { Coluna: new Q().slerp(chest, 0.5) };
  pose.Peito = pose.Coluna.clone().invert().multiply(chest);
  const parent = {};
  for (const [b, c, start, end] of pairs) {
    const axis = node(target, c).position.clone().normalize();
    const aim = points[end].clone().sub(points[start]).normalize();
    const base = parent[b] ?? (start < 20 ? chest : new Q());
    aim.applyQuaternion(base.clone().invert());
    pose[b] = new Q().setFromUnitVectors(axis, aim);
    parent[c] = base.clone().multiply(pose[b]);
  }
  for (const key in pose)
    if (prev?.[key]) pose[key] = prev[key].clone().slerp(pose[key], 0.56);
  return pose;
}
export function transfer(source, target) {
  const root = source.scene;
  if (!source.animations.length)
    throw Error("O GLB de referência precisa ter movimentos.");
  const donor = {};
  root.traverse((o) => {
    if (o.isBone) donor[o.name.replace(/^mixamorig_?/i, "")] = o;
  });
  const direct = names.every((n) => donor[n]);
  const mapped = {
    11: "LeftArm",
    12: "RightArm",
    13: "LeftForeArm",
    14: "RightForeArm",
    15: "LeftHand",
    16: "RightHand",
    23: "LeftUpLeg",
    24: "RightUpLeg",
    25: "LeftLeg",
    26: "RightLeg",
    27: "LeftFoot",
    28: "RightFoot",
  };
  if (!direct && !Object.values(mapped).every((n) => donor[n]))
    throw Error("Use um GLB Forge ou Mixamo com braços e pernas nomeados.");
  const mixer = new T.AnimationMixer(root);
  return source.animations.map((clip) => {
    const samples = Math.max(2, Math.ceil(clip.duration * 30)),
      frames = [];
    if (samples > 3600 || !clip.duration)
      throw Error("Use clipes entre 0 e 120 segundos.");
    mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play().clampWhenFinished =
      true;
    for (let i = 0; i <= samples; i++) {
      const t = (clip.duration * i) / samples;
      mixer.setTime(t);
      root.updateMatrixWorld(true);
      let pose = {};
      if (direct) {
        for (const n of names) pose[n] = donor[n].quaternion.clone();
      } else {
        const points = {};
        for (const k in mapped)
          points[k] = donor[mapped[k]].getWorldPosition(new V());
        pose = worldToRig(target, points);
      }
      frames.push({ t, pose });
    }
    mixer.stopAllAction();
    const result = fromFrames("GLB · " + (clip.name || "Movimento"), frames);
    if (direct)
      for (const tr of clip.tracks)
        if (
          tr.name === "Quadril.position" ||
          (/^(Faixa|Pano|Cabelo)\d\.quaternion$/.test(tr.name) &&
            node(target, tr.name.split(".")[0]))
        )
          result.tracks.push(tr.clone());
    return result;
  });
}
let engine;
async function tracker() {
  if (engine) return engine;
  const bytes = (id) =>
    Uint8Array.from(atob(document.getElementById(id).textContent), (c) =>
      c.charCodeAt(0),
    );
  const url = (id, type) =>
    URL.createObjectURL(new Blob([bytes(id)], { type }));
  const wasmLoaderPath = url("loaderJS", "text/javascript"),
    wasmBinaryPath = url("wasmFile", "application/wasm");
  try {
    engine = await PoseLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetBuffer: bytes("poseModel"), delegate: "CPU" },
        runningMode: "IMAGE",
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
      },
    );
    return engine;
  } finally {
    URL.revokeObjectURL(wasmLoaderPath);
    URL.revokeObjectURL(wasmBinaryPath);
  }
}
export async function capture(file, target, progress, signal) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  const event = (type) =>
    new Promise((ok, no) => {
      const fail = () =>
        no(Error("Este navegador não decodificou o vídeo. Tente MP4 H.264."));
      video.onerror = fail;
      video["on" + type] = () => {
        video.onerror = null;
        ok();
      };
    });
  const loaded = event("loadeddata");
  video.src = URL.createObjectURL(file);
  try {
    await loaded;
    if (!Number.isFinite(video.duration) || video.duration < 0.2)
      throw Error("Use um vídeo de pelo menos 0,2 s.");
    progress("Preparando captura local…");
    const detector = await tracker();
    const frames = [],
      end = Math.min(video.duration, 10),
      total = Math.ceil(end * 15);
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d");
    const scale = Math.min(
      1,
      640 / Math.max(video.videoWidth, video.videoHeight),
    );
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted();
      const t = i / 15;
      if (i) {
        const ready = event("seeked");
        video.currentTime = t;
        await ready;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const res = detector.detect(canvas);
      const landmarks = res.worldLandmarks[0];
      if (
        landmarks &&
        [11, 12, 23, 24].every((k) => landmarks[k].visibility > 0.42)
      ) {
        const points = landmarks.map((l) => new V(l.x, -l.y, -l.z));
        frames.push({
          t,
          pose: worldToRig(target, points, frames.at(-1)?.pose),
        });
      }
      progress(
        "Captura local · " +
          (i + 1) +
          " / " +
          total +
          " · " +
          frames.length +
          " poses",
      );
    }
    if (frames.length < Math.max(3, total * 0.4))
      throw Error(
        "Poucas poses detectadas. Filme uma pessoa de corpo inteiro, de frente, com fundo limpo.",
      );
    const start = frames[0].t;
    for (const f of frames) f.t -= start;
    return fromFrames("Vídeo · " + file.name.replace(/\.[^.]+$/, ""), frames);
  } finally {
    URL.revokeObjectURL(video.src);
    video.removeAttribute("src");
    video.load();
  }
}
