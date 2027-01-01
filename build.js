import { build } from "esbuild";
import fs from "node:fs";
const js = (
  await build({
    entryPoints: ["studio.js"],
    bundle: true,
    minify: true,
    write: false,
    format: "iife",
  })
).outputFiles[0].text;
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync(
  "dist/CharacterForge.html",
  fs
    .readFileSync("index.html", "utf8")
    .replace(
      "<!--app-->",
      () =>
        "<!--tools--><script>\n/*" +
        fs.readFileSync("MEDIAPIPE-LICENSE.txt", "utf8") +
        "\nMediaPipe Tasks Vision / Google\n" +
        fs.readFileSync("THREE-LICENSE.txt", "utf8") +
        "\n" +
        fs.readFileSync("MESHOPT-LICENSE.txt", "utf8") +
        "*/\n" +
        js.replaceAll("</script", "<\\/script") +
        "</script>",
    ),
);
// Optional local-only edition with an animated GLB embedded.
if (process.argv[2]) {
  const data = fs.readFileSync(process.argv[2]).toString("base64");
  const html = fs.readFileSync("dist/CharacterForge.html", "utf8");
  fs.writeFileSync(
    "dist/CharacterForge-Samurai.html",
    html.replace(
      "<!--asset-->",
      () =>
        '<script type="application/octet-stream" id="samuraiData">' +
        data +
        "</script>",
    ),
  );
}
if (process.argv[3]) {
  const folder =
    "node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal";
  const embed = (id, file) =>
    '<script type="application/octet-stream" id="' +
    id +
    '">' +
    fs.readFileSync(file).toString("base64") +
    "</script>";
  const files =
    embed("loaderJS", folder + ".js") +
    embed("wasmFile", folder + ".wasm") +
    embed("poseModel", process.argv[3]);
  const html = fs.readFileSync("dist/CharacterForge-Samurai.html", "utf8");
  fs.writeFileSync(
    "dist/Studio.html",
    html.replace("<!--tools-->", () => files),
  );
}
