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
      () => "<script>\n/*"+fs.readFileSync("THREE-LICENSE.txt","utf8")+ "\n" + fs.readFileSync("MESHOPT-LICENSE.txt","utf8")+"*/\n" + js.replaceAll("</script", "<\\/script") + "</script>",
    ),
);
// Optional local-only edition with an animated GLB embedded.
if (process.argv[2]) {
  const data = fs.readFileSync(process.argv[2]).toString("base64");
  const html = fs.readFileSync("dist/CharacterForge.html", "utf8");
  fs.writeFileSync("dist/CharacterForge-Samurai.html",html.replace("<!--asset-->",()=>'<script type="application/octet-stream" id="samuraiData">'+data+'</script>'));
}
