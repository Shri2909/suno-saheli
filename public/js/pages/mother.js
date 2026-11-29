// Suno Saheli — entry for `/` (the mother's 2 am screen). Boot order: config -> capabilities -> store -> ui -> flow.
import { loadConfig } from "../config.js";
import { caps, detect, activeBanners, BANNERS } from "../capabilities.js";
import { setSuppressListen } from "../voice/earcons.js";
import { store } from "../store.js";
import { ui } from "../ui.js";
import { createMother } from "../flows/mother.js";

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
createMother(cfg).start();
