import { capture, transfer } from "./transfer.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { autorig } from "./rig.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { sentinel } from "./sentinel.js";
const $ = (id) => document.getElementById(id),
  stage = $("stage"),
  status = $("status");
let renderer,
  original,
  current,
  helper,
  assetName,
  rigged = false;
let undoStack = [],
  task;
const panel = $("rigPanel");
function refresh() {
  $("shOut").value = $("sh").value + "%";
  $("hpOut").value = $("hp").value + "%";
}
$("sh").oninput = $("hp").oninput = refresh;
refresh();

function notice(message = "") {
  $("notice").hidden = !message;
  $("notice").textContent = message;
}
$("generate").onclick = animate;
$("auto").onchange = () => {
  if ($("auto").checked && original && !rigged) animate();
};
function animate() {
  try {
    const data = autorig(
      original,
      $("profile").value,
      +$("hp").value / 100,
      +$("sh").value / 100,
    );
    mount(data.root, assetName, data.clips, null, true);
    $("clip").selectedIndex = 1;
    choose();
    $("side").click();
  } catch (err) {
    console.error(err);
    notice("Não foi possível animar. " + err.message);
    $("report").textContent = err.message;
    $("params").open = true;
  }
}
$("apply").onclick = animate;
$("restore").onclick = () => {
  mount(original, assetName);
  $("params").open = true;
};
$("bones").onchange = () => {
  if (helper) helper.visible = $("bones").checked;
};
$("glb").onclick = async () => {
  if (+$("delta").value) $("key").click();
  const src = current,
    filename = assetName.replace(/\.glb$/i, "") + "-animado.glb";
  $("glb").disabled = true;
  status.textContent = "Preparando GLB com todos os movimentos…";
  try {
    const paused = playing;
    play(false);
    mixer.stopAllAction();
    const idx = $("clip").selectedIndex,
      oldPhase = phase;
    const exp = new GLTFExporter();
    let result;
    try {
      result = await exp.parseAsync(src, {
        binary: true,
        animations: clips,
        trs: true,
      });
    } finally {
      if (src === current) {
        $("clip").selectedIndex = idx;
        choose();
        phase = oldPhase;
        play(paused);
      }
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([result], { type: "model/gltf-binary" }),
    );
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    status.textContent = "GLB animado exportado.";
  } catch (e) {
    console.error(e);
    status.textContent = "Erro ao gerar GLB. Verifique as texturas.";
  } finally {
    $("glb").disabled = false;
  }
};

try {
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
} catch (e) {
  status.textContent =
    "WebGL 2 indisponível. Ative a aceleração gráfica ou use outro navegador.";
  throw e;
}
stage.prepend(renderer.domElement);
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
camera.position.set(3, 1, 7);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enablePan = false;
orbit.minZoom = 0.4;
orbit.maxZoom = 2.2;
orbit.addEventListener("change", () => {
  $("zoom").value = Math.round(camera.zoom * 100);
  $("zoomOut").value = $("zoom").value + "%";
});
$("zoom").oninput = () => {
  camera.zoom = $("zoom").value / 100;
  camera.updateProjectionMatrix();
  orbit.update();
};
function view(x, y, z) {
  camera.position.set(x, y, z);
  orbit.update();
}
$("front").onclick = () => view(0, 0, 7);
$("side").onclick = () => view(-7, 0, 0);
$("angle").onclick = () => view(4, 1, 7);
$("flip").onclick = () => {
  container.rotation.y = container.rotation.y ? 0 : Math.PI;
};
scene.add(new T.HemisphereLight(0xf1faff, 0x78849b, 1.7));
for (const [x, y, z, c, i] of [
  [4, 6, 5, 0xffebdb, 2.3],
  [-3, 2, -4, 0x6effe2, 3.6],
  [-4, 1, 3, 0xc1dfff, 1],
]) {
  const light = new T.DirectionalLight(c, i);
  light.position.set(x, y, z);
  scene.add(light);
}
const grid = new T.GridHelper(24, 48, 0x69818c, 0x53616a);
grid.material.transparent = true;
grid.material.opacity = 0.42;
scene.add(grid);
function resize() {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  const size = Math.min(w, h);
  renderer.setSize(size, size, false);
  const css = renderer.domElement.style;
  css.width = css.height = size + "px";
  css.left = (w - size) / 2 + "px";
  css.top = (h - size) / 2 + "px";
  css.outline = "1px solid #ffffff12";
}
new ResizeObserver(resize).observe(stage);
resize();
let container,
  bot,
  mixer,
  clips = [],
  phase = 0,
  duration = 2,
  playing = true;
function play(v) {
  playing = v;
  $("play").textContent = v ? "Ⅱ Pausar" : "▶ Tocar";
}
$("play").onclick = () => play(!playing);
function pose(t) {
  if (bot) bot.pose(t, $("clip").selectedIndex === 1);
  else if (mixer) {
    mixer.setTime(t * duration);
    if (+$("delta").value && !$("tools").hidden) {
      const tr = clips[$("clip").selectedIndex].tracks.find(
        (tr) => tr.name === $("joint").value,
      );
      const obj = current.getObjectByName(tr.name.split(".")[0]);
      obj.quaternion
        .fromArray(tr.createInterpolant().evaluate(t * duration))
        .multiply(adjustment(1));
    }
  }
}
function choose() {
  phase = 0;
  resetDelta();
  const n = $("clip").selectedIndex;
  mixer?.stopAllAction();
  if (clips[n]) mixer.clipAction(clips[n]).play();
  duration = clips[n]?.duration || (n === 1 ? 1 : 3);
  const forge = rigged || !!current.getObjectByName("ForgeRig");
  $("tools").hidden = !(forge && clips.length);
  if (forge && clips.length) {
    $("glb").hidden = false;
    const prior = $("joint").value;
    $("joint").replaceChildren(
      ...clips[n].tracks
        .filter((tr) => tr.name.endsWith(".quaternion"))
        .map((tr) => new Option(tr.name.split(".")[0], tr.name)),
    );
    if ([...$("joint").options].some((op) => op.value === prior))
      $("joint").value = prior;

    const zoom =
      {
        Ataque: 0.68,
        Salto: 0.71,
        Defesa: 0.85,
        Corrida: 0.77,
        Caminhada: 0.88,
        Impacto: 0.85,
      }[clips[n]?.name] || 0.94;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    $("zoom").value = Math.round(100 * zoom);
    $("zoomOut").value = $("zoom").value + "%";
  }
  play(!!bot || !!clips.length);
}
$("clip").onchange = choose;
function mount(root, name, animations = [], demo = null, generated = false) {
  root.removeFromParent();
  root.updateMatrixWorld(true);

  const box = new T.Box3().setFromObject(root, true),
    d = box.getSize(new T.Vector3());
  const factor = 1.65 / Math.max(d.x, d.y, d.z);
  if (!Number.isFinite(factor)) throw Error("Modelo vazio");
  if (helper) {
    scene.remove(helper);
    helper.dispose();
    helper = null;
  }
  if (container) {
    scene.remove(container);
    if (current === original) current.removeFromParent();
    container.traverse((o) => {
      o.skeleton?.dispose();
      o.geometry?.dispose();
      if (rigged && original) return;
      for (const m of [o.material].flat().filter(Boolean)) {
        for (const value of Object.values(m))
          if (value?.isTexture) value.dispose();
        m.dispose();
      }
    });
  }
  task?.abort();
  undoStack = [];
  $("result").textContent = "";
  current = root;
  rigged = generated;
  container = new T.Group();
  const offset = new T.Group();
  offset.position.copy(box.getCenter(new T.Vector3())).negate();
  offset.add(root);
  container.add(offset);
  container.scale.setScalar(factor);
  scene.add(container);
  grid.position.y = (-d.y * factor) / 2 - 0.01;
  let boneCount = 0;
  root.traverse((o) => {
    if (o.isBone) boneCount++;
  });
  $("bones").checked = false;
  $("skelLabel").hidden = !boneCount;
  if (boneCount) {
    helper = new T.SkeletonHelper(root);
    helper.visible = false;
    helper.renderOrder = 100;
    helper.material.depthTest = false;
    helper.material.transparent = true;
    scene.add(helper);
  }
  notice();
  $("generate").hidden = !original || generated;
  if (original && !generated)
    notice("Modelo original. Toque em Animar agora para criar os movimentos.");
  panel.hidden = !original;
  $("restore").hidden = !generated;
  $("glb").hidden = !generated;
  $("mode").textContent = generated
    ? "AUTO RIG"
    : demo
      ? "DEMONSTRAÇÃO"
      : animations.length
        ? "ANIMAÇÃO"
        : "ORIGINAL";
  $("report").textContent = demo
    ? "Importe um humanoide em pé para criar o esqueleto e os movimentos."
    : boneCount +
      " ossos · " +
      animations.length +
      " movimentos" +
      (generated ? " · " + $("profile").selectedOptions[0].text : "");
  if (original && !generated) $("params").open = true;
  if (generated) $("params").open = false;
  bot = demo;
  clips = animations;
  mixer = clips.length ? new T.AnimationMixer(root) : null;
  $("model").textContent = name;
  const names = bot
    ? ["Repouso", "Marcha"]
    : clips.length
      ? clips.map((c, i) => c.name || "Clipe " + (i + 1))
      : ["Pose estática"];
  $("clip").replaceChildren(...names.map((n) => new Option(n)));
  $("play").disabled = $("time").disabled = !bot && !clips.length;
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  view(4, 1, 7);
  $("zoom").value = 100;
  $("zoomOut").value = "100%";
  choose();
  status.textContent = bot
    ? "Demonstração local · 2 animações"
    : clips.length
      ? clips.length + " animações carregadas"
      : "Modelo carregado em pose estática. Este GLB não contém animações.";
}
$("demo").onclick = () => {
  original = null;
  const b = sentinel();
  mount(b.root, "Sentinela 01", [], b);
};
$("demo").click();
$("openFile").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  await importModel(file);
};
async function importModel(file, bundled = false) {
  notice("Abrindo o personagem…");
  try {
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!/^(blob:|data:)/.test(url)) throw Error("Recurso externo");
      return url;
    });
    const glb = await new GLTFLoader(manager)
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(await file.arrayBuffer(), "");
    let count = 0,
      skinned = false;
    glb.scene.traverse((o) => {
      if (o.isMesh) count += o.geometry.attributes.position.count;
      if (o.isSkinnedMesh) skinned = true;
    });
    original = null;
    assetName = file.name;
    mount(glb.scene, file.name, glb.animations);
    if (
      glb.animations.length &&
      (bundled || current.getObjectByName("ForgeRig"))
    ) {
      const walk = clips.findIndex((c) => c.name === "Caminhada");
      if (walk >= 0) {
        $("clip").selectedIndex = walk;
        choose();
        $("side").click();
      }
      if (bundled) $("glb").hidden = false;
    }
    if (!glb.animations.length && count > 0) {
      original = glb.scene;
      const d = new T.Box3().setFromObject(original).getSize(new T.Vector3());
      $("profile").value =
        count === 59631 && Math.abs(d.z / d.y - 0.831) < 0.02
          ? "sam"
          : d.x / d.y > 0.87
            ? "tee"
            : d.x / d.y > 0.59
              ? "wide"
              : "down";
      $("hp").value = 49;
      $("sh").value = 73.5;
      refresh();
      panel.hidden = false;
      $("restore").hidden = true;
      $("params").open = true;
      $("generate").hidden = false;
      if ($("auto").checked && count >= 50) animate();
      else
        notice(
          count < 50
            ? "Poucos vértices para identificar um corpo. Use um humanoide em pé."
            : "Animação automática desligada. Toque em Animar agora.",
        );
      if (skinned && rigged)
        notice(
          "O esqueleto sem movimentos foi substituído nesta cópia. O original foi preservado.",
        );
    } else if (!glb.animations.length) {
      notice("O arquivo não contém uma malha de personagem.");
    }
  } catch (err) {
    console.warn(err);
    status.textContent =
      "Falha ao abrir. Use GLB autocontido sem Draco ou KTX2.";
  }
  if (status.textContent.startsWith("Falha")) notice(status.textContent);
}
function settings() {
  const size = +$("size").value;
  $("count").max = Math.min(48, (4096 / size) ** 2);
  const n = +$("count").value,
    cols = Math.ceil(Math.sqrt(n)),
    rows = Math.ceil(n / cols);
  $("time").max = n - 1;
  $("amount").value = n;
  $("dims").textContent =
    cols +
    " × " +
    rows +
    " células · " +
    cols * size +
    " × " +
    rows * size +
    " px · Fundo transparente";
  return { size, n, cols, rows };
}
$("size").onchange = $("count").oninput = settings;
settings();
$("time").oninput = () => {
  resetDelta();
  play(false);
  phase = $("time").value / $("count").value;
};
let last = performance.now();
function draw(now) {
  if (playing)
    phase =
      (phase +
        (Math.min(0.1, (now - last) / 1000) * +$("speed").value) / duration) %
      1;
  last = now;
  pose(phase);
  const n = +$("count").value,
    i = Math.floor(phase * n);
  $("time").value = i;
  $("frame").textContent = i + 1 + "/" + n;
  renderer.render(scene, camera);
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
async function save(sheet) {
  if (+$("delta").value) $("key").click();
  const { size, n, cols, rows } = settings();
  const out = document.createElement("canvas");
  out.width = size * (sheet ? cols : 1);
  out.height = size * (sheet ? rows : 1);
  const ctx = out.getContext("2d");
  try {
    grid.visible = false;
    if (helper) helper.visible = false;
    renderer.setSize(size, size, false);
    for (let i = 0; i < (sheet ? n : 1); i++) {
      pose(sheet ? i / n : phase);
      renderer.render(scene, camera);
      ctx.drawImage(
        renderer.domElement,
        (i % cols) * size,
        Math.floor(i / cols) * size,
      );
    }
  } finally {
    grid.visible = true;
    if (helper) helper.visible = $("bones").checked;
    resize();
    pose(phase);
    renderer.render(scene, camera);
  }
  const blob = await new Promise((resolve) => out.toBlob(resolve));
  if (!blob) throw Error();
  const link = document.createElement("a");
  link.download =
    ($("model").textContent + "-" + $("clip").value).replace(
      /[^a-z0-9_-]/gi,
      "_",
    ) +
    (sheet ? "-" + n + "q-" + cols + "x" + rows : "-quadro") +
    ".png";
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  status.textContent = "PNG gerado · " + out.width + " × " + out.height + " px";
}
for (const id of ["sheet", "still"])
  $(id).onclick = () =>
    save(id === "sheet").catch(
      () =>
        (status.textContent = "Falha na exportação. Tente reduzir o tamanho."),
    );

const bundled = $("samuraiData");
if (bundled) {
  const bytes = Uint8Array.from(atob(bundled.textContent.trim()), (c) =>
    c.charCodeAt(0),
  );
  bundled.remove();
  $("openFile").disabled = $("demo").disabled = true;
  importModel(new File([bytes], "Samurai.glb"), true).finally(() => {
    $("openFile").disabled = $("demo").disabled = false;
  });
}

function resetDelta() {
  $("delta").value = 0;
  $("degrees").value = "0°";
}
function adjustment(scale) {
  const axis = new T.Vector3();
  axis[$("axis").value] = 1;
  return new T.Quaternion().setFromAxisAngle(
    axis,
    (+$("delta").value * scale * Math.PI) / 180,
  );
}
function replaceClip(i, clip, t) {
  const z = camera.zoom;
  mixer.stopAllAction();
  mixer.uncacheClip(clips[i]);
  clips[i] = clip;
  $("clip").selectedIndex = i;
  choose();
  play(false);
  phase = t;
  camera.zoom = z;
  camera.updateProjectionMatrix();
  $("zoom").value = z * 100;
  $("zoomOut").value = $("zoom").value + "%";
  pose(phase);
}
$("delta").oninput = () => {
  play(false);
  $("degrees").value = $("delta").value + "°";
};
$("axis").onchange = $("joint").onchange = resetDelta;
$("play").onclick = () => {
  if (+$("delta").value) $("key").click();
  play(!playing);
};
$("key").onclick = () => {
  if (!+$("delta").value) return;
  const i = $("clip").selectedIndex,
    clip = clips[i].clone(),
    idx = clip.tracks.findIndex((t) => t.name === $("joint").value);
  const track = clip.tracks[idx],
    originalTrack = track.createInterpolant(),
    values = [],
    times = [];
  const steps = Math.max(100, track.times.length - 1);
  for (let j = 0; j <= steps; j++) {
    const u = j / steps,
      d = Math.abs(u - phase),
      w = Math.max(0, 1 - Math.min(d, 1 - d) / 0.14);
    const q = new T.Quaternion().fromArray(
      originalTrack.evaluate(u * duration),
    );
    q.multiply(adjustment(w * w * (3 - 2 * w)));
    times.push(u * duration);
    values.push(...q.toArray());
  }
  clip.tracks[idx] = new T.QuaternionKeyframeTrack(track.name, times, values);
  undoStack.push([i, clips[i], phase]);
  if (undoStack.length > 30) undoStack.shift();
  replaceClip(i, clip, phase);
  status.textContent = "Correção aplicada ao movimento.";
};
$("undo").onclick = () => {
  if (undoStack.length) replaceClip(...undoStack.pop());
  else resetDelta();
};
$("videoTools").hidden = !$("poseModel");
$("cancel").onclick = () => task?.abort();
for (const [id, btn] of [
  ["movie", "videoBtn"],
  ["donor", "donorBtn"],
]) {
  $(btn).onclick = () => $(id).click();
  $(id).onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = "";
    const target = current,
      report = (s) => {
        $("result").textContent = s;
      };
    task = new AbortController();
    $("donorBtn").disabled = $("videoBtn").disabled = true;
    $("cancel").hidden = id !== "movie";
    play(false);
    try {
      let extra;
      if (id === "movie")
        extra = [await capture(f, target, report, task.signal)];
      else {
        const manager = new T.LoadingManager().setURLModifier((url) => {
          if (!/^(blob:|data:)/.test(url))
            throw Error("Use um GLB autocontido.");
          return url;
        });
        const data = await new GLTFLoader(manager)
          .setMeshoptDecoder(MeshoptDecoder)
          .parseAsync(await f.arrayBuffer(), "");
        extra = transfer(data, target);
      }
      if (target !== current || task.signal.aborted) return;
      const n = clips.length;
      for (const c of extra) {
        while (clips.some((a) => a.name === c.name)) c.name += " +";
        clips.push(c);
        $("clip").add(new Option(c.name));
      }
      $("clip").selectedIndex = n;
      choose();
      $("report").textContent = $("report").textContent.replace(
        /\d+ movimentos/,
        clips.length + " movimentos",
      );
      report(
        extra.length + " movimento(s) adicionado(s). Baixe o GLB para salvar.",
      );
    } catch (e) {
      if (target === current)
        report(task.signal.aborted ? "Captura cancelada." : e.message);
      console.warn(e);
    } finally {
      $("donorBtn").disabled = $("videoBtn").disabled = false;
      $("cancel").hidden = true;
    }
  };
}
