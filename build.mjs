// 토스 미니앱용 빌드: dist/ 에 정적 파일을 모으고, SDK·Firebase를 묶어요.
import { build } from "esbuild";
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/vendor", { recursive: true });

const files = ["index.html", "square.html", "privacy.html", "terms.html", "style.css", "toss.css", "square.css",
  "data.js", "firebase-config.js", "share.js", "app.js", "gate.js", "square.js"];
for (const f of files) cpSync(f, "dist/" + f);
cpSync("icons", "dist/icons", { recursive: true });

// 손글씨 글꼴: 앱에서 쓰는 글자만 남겨 넣어요
import { execSync } from "node:child_process";
execSync("python3 tools/fonts.py .", { stdio: "inherit" });

await build({ entryPoints: ["src/toss.js"], bundle: true, minify: true, format: "iife", target: "es2018", outfile: "dist/vendor/toss.js" });
await build({ entryPoints: ["src/firebase.js"], bundle: true, minify: true, format: "esm", target: "es2018", outfile: "dist/vendor/firebase.js" });
console.log("built:", readdirSync("dist").join(" "));
