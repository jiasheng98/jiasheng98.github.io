import { chromium } from "playwright-core";
const out = process.argv[2];
const jobs = JSON.parse(process.argv[3]);
const b = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu"],
});
const p = await b.newPage({ viewport: { width: 1200, height: 1200 } });
p.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
p.on("pageerror", (e) => console.log("pageerror:", e.message));
for (const [name, qs] of Object.entries(jobs)) {
  await p.goto(`http://127.0.0.1:4600/scene.html?${qs}`);
  await p.waitForFunction(() => window.done === true, null, { timeout: 30000 });
  await p.waitForTimeout(300);
  await p.locator("canvas").screenshot({ path: `${out}/${name}.png` });
}
await b.close();
