import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { resolve, relative, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const entries = ["index.html","favicon.svg","client/source-themes/index.html","client/source-themes/themes.js","client/source-themes/themes.css",
  ...["index.html","view.html","ngss3.html","preview.css","app.css","ngss3.css","markets.css","preview.js","app.js","bridge.js","route.js","route.css","route.html","guide.html","components/ops/app.js","ngss3.js",
    "components/lobby/lobby.css","components/detail/detail.css","components/betslip/betslip.css","components/scenes/scenes.css"].map(p=>"client/polymarket/"+p)];
entries.push(...["ops.html","index.html","manager.js","manager.css"].map(p=>"backoffice/polymarket/"+p));
const files = new Set(entries);
for (const folder of ["client/polymarket/assets","client/source-themes/assets/in","client/source-themes/assets/sf"]) {
  for (const name of await readdir(resolve(root,folder))) if (/\.(?:jpg|webp|png|svg)$/i.test(name)) files.add(folder+"/"+name);
}
for (const file of files) {
  if (!file.endsWith(".js")) continue;
  const code = await readFile(resolve(root,file),"utf8");
  for (const [,dep] of code.matchAll(/(?:from\s*|import\s*\(?\s*)["'](\.[^"']+\.js)["']/g)) {
    const path = relative(root,resolve(root,dirname(file),dep)).replaceAll("\\","/");
    if (!path.startsWith("client/polymarket/")) throw Error("Unexpected runtime import "+path);
    files.add(path);
  }
}
const sorted=[...files].sort();
if(process.argv.includes("--manifest")) console.log(sorted.join("\n"));
else {
  const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml"};
  const base="/DZPrototypes/";
  createServer(async (req,res)=>{
    const path=new URL(req.url,"http://127.0.0.1").pathname;
    const file=path.startsWith(base) ? (path.slice(base.length)||"index.html") : "";
    if (!files.has(file)) { res.writeHead(404);res.end();return; }
    try {const body=await readFile(resolve(root,file));res.writeHead(200,{"Content-Type":mime[extname(file)],"Cache-Control":"no-store"});res.end(body);}
    catch {res.writeHead(404);res.end();}
  }).listen(8795,"127.0.0.1",()=>console.log("http://127.0.0.1:8795"+base+"client/polymarket/ngss3.html"));
}
