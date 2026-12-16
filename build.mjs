// 토스 미니앱용 빌드: dist/ 에 정적 파일을 모으고, SDK·Firebase를 묶어요.
import { build } from "esbuild";
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/vendor", { recursive: true });

const files = ["index.html", "square.html", "privacy.html", "style.css", "toss.css", "square.css",
  "data.js", "firebase-config.js", "share.js", "app.js", "gate.js", "square.js"];
for (const f of files) cpSync(f, "dist/" + f);
cpSync("icons", "dist/icons", { recursive: true });

// 글꼴(Pretendard)은 묶어서 넣어요
const fsrc = "node_modules/pretendard/dist/web/variable/";
cpSync(fsrc + "woff2-dynamic-subset", "dist/fonts/woff2-dynamic-subset", { recursive: true });
writeFileSync("dist/fonts/pretendard.css", readFileSync(fsrc + "pretendardvariable-dynamic-subset.css", "utf8"));

await build({ entryPoints: ["src/toss.js"], bundle: true, minify: true, format: "iife", target: "es2018", outfile: "dist/vendor/toss.js" });
await build({ entryPoints: ["src/firebase.js"], bundle: true, minify: true, format: "esm", target: "es2018", outfile: "dist/vendor/firebase.js" });
console.log("built:", readdirSync("dist").join(" "));
