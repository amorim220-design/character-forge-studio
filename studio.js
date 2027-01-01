import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { sentinel } from "./sentinel.js";
const $ = (id) => document.getElementById(id),
  stage = $("stage"),
  status = $("status");
let renderer;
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
$("flip").onclick = () => { container.rotation.y = container.rotation.y ? 0 : Math.PI; };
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
  else if (mixer) mixer.setTime(t * duration);
}
function choose() {
  phase = 0;
  const n = $("clip").selectedIndex;
  mixer?.stopAllAction();
  if (clips[n]) mixer.clipAction(clips[n]).play();
  duration = clips[n]?.duration || (n === 1 ? 1 : 3);
  play(!!bot || !!clips.length);
}
$("clip").onchange = choose;
function mount(root, name, animations = [], demo = null) {
  const box = new T.Box3().setFromObject(root, true),
    d = box.getSize(new T.Vector3());
  const factor = 1.65 / Math.max(d.x, d.y, d.z);
  if (!Number.isFinite(factor)) throw Error("Modelo vazio");
  if (container) {
    scene.remove(container);
    container.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat().filter(Boolean)) {
        for (const value of Object.values(m))
          if (value?.isTexture) value.dispose();
        m.dispose();
      }
    });
  }
  container = new T.Group();
  const offset = new T.Group();
  offset.position.copy(box.getCenter(new T.Vector3())).negate();
  offset.add(root);
  container.add(offset);
  container.scale.setScalar(factor);
  scene.add(container);
  grid.position.y = (-d.y * factor) / 2 - 0.01;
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
  const b = sentinel();
  mount(b.root, "Sentinela 01", [], b);
};
$("demo").click();
$("openFile").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  try {
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!/^(blob:|data:)/.test(url)) throw Error("Recurso externo");
      return url;
    });
    const glb = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(
      await file.arrayBuffer(),
      "",
    );
    mount(glb.scene, file.name, glb.animations);
  } catch (err) {
    console.warn(err);
    status.textContent =
      "Falha ao abrir. Use GLB autocontido sem Draco ou KTX2.";
  }
};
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
  play(false);
  phase = $("time").value / $("count").value;
};
let last = performance.now();
function draw(now) {
  if (playing)
    phase = (phase + Math.min(0.1, (now - last) / 1000) / duration) % 1;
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
  const { size, n, cols, rows } = settings();
  const out = document.createElement("canvas");
  out.width = size * (sheet ? cols : 1);
  out.height = size * (sheet ? rows : 1);
  const ctx = out.getContext("2d");
  try {
    grid.visible = false;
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
