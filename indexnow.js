#!/usr/bin/env node
/* Submit every URL in sitemap.xml to IndexNow (Bing, Yandex, Seznam, Naver and others share it).
   Run AFTER a deploy is live:  node indexnow.js
   The key file (<key>.txt at the site root) must be reachable at https://importautospecialist.ca/<key>.txt.
   Dev-only: listed in .vercelignore so it is never deployed. */
const fs = require("fs");
const path = require("path");
const HOST = "importautospecialist.ca";
const keyFile = fs.readdirSync(__dirname).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) { console.error("No IndexNow key file found."); process.exit(1); }
const key = fs.readFileSync(path.join(__dirname, keyFile), "utf8").trim();
const urlList = [...fs.readFileSync(path.join(__dirname, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${keyFile}`, urlList }),
}).then((r) => console.log(`IndexNow: HTTP ${r.status} for ${urlList.length} URLs (200 or 202 = accepted)`))
  .catch((e) => { console.error("IndexNow request failed:", e.message); process.exit(1); });
