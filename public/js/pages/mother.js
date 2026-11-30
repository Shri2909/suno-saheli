// Suno Saheli — entry for `/` (the mother's 2 am screen). Boot order: config -> capabilities -> store -> ui -> flow.
import { loadConfig } from "../config.js";
import { caps, detect, activeBanners, BANNERS } from "../capabilities.js";
import { setSuppressListen } from "../voice/earcons.js";
import { store } from "../store.js";
import { ui } from "../ui.js";
import { createMother } from "../flows/mother.js";
import { unlock } from "../voice/audio.js";

const cfg = await loadConfig();
ui.init();
await store.init("mother");
await detect();
setSuppressListen(caps.android);
const refreshBanners = () => ui.banners(activeBanners(), BANNERS);
refreshBanners();
ui.sync(store.online ? "ok" : "pending");
store.on((e) => {
  if (e.type === "offline" || e.type === "online") { caps.online = e.type === "online"; refreshBanners(); ui.sync(store.online ? "ok" : "pending"); }
  if (e.type === "reset") ui.toast("डेमो रीसेट हुआ", "Demo was reset");
});
document.getElementById("version").textContent = `v${cfg.version}`;

// Desktop: Rekha didi's screen lives on the right, so the loop closes in front of the judge (no new tab).
if (window.top === window && matchMedia("(min-width: 1100px)").matches) {
  document.body.dataset.pane = "1";
  document.getElementById("asha-pane").hidden = false;
  document.getElementById("asha-frame").src = "/asha?embed=1";
}

createMother(cfg).start();

// "Watch the 90-second story" (and ?demo=1): the whole loop, through the real pipeline, no mic needed.
const startDemo = async () => { unlock(); (await import("../flows/demo.js")).runDemo(); };
document.getElementById("btn-demo")?.addEventListener("click", startDemo);
if (new URLSearchParams(location.search).get("demo") === "1") setTimeout(startDemo, 1200);
