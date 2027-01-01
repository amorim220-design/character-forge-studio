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
