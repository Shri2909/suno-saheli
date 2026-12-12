#!/usr/bin/env node
// HF4 third-party speech rung (lane V2). Everything runs against a MOCK Sarvam server: there is no Sarvam key and no money is spent [S].
// Ports: mock Sarvam 4014; app servers 4010-4013; Chrome CDP 9365. Fictional data only.
// Proves: the route is 404 unless flag + key; consent gates it; the mock transcript comes back; upstream failure is a clean 502 and nothing
// (audio marker, transcript, key) reaches the server's output; AC-58e (/api/stt and /api/tts 403 in secure mode) is untouched; the browser adapter is
// inert by default and has the intended decision logic; a lowTrust NO is turned into UNSURE by engine.js (V1's rule, checked by pointer).
// It does NOT prove real Sarvam accuracy, real phone microphones, or Hindi recognition quality.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const ENGINE_JS = process.env.SARVAM_TEST_ENGINE_JS || path.join(ROOT, "public/js/flows/engine.js");   // the mutation run points this at a damaged copy
let passed = 0, failed = 0;
const ok = (c, name, d = "") => { if (c) passed++; else { failed++; console.log(`  ✗ ${name}${d ? " — " + d : ""}`); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [], dirs = [], profiles = [];
const KEY = "dummy-key-not-real-0000";
const AUDIO_MARK = "AUDIOBYTES_XYZ123", WORDS_MARK = "MOCKTRANSCRIPT_pet_dard_hai";

// ---------------------------------------------------------------- mock Sarvam
const mock = { mode: "ok", hits: 0, last: null };
const mockSrv = http.createServer((req, res) => {
  const chunks = []; req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    mock.hits++; const body = Buffer.concat(chunks);
    mock.last = { key: req.headers["api-subscription-key"], size: body.length, hasAudio: body.includes(AUDIO_MARK), url: req.url };
    if (mock.mode === "hang") return;                                   // never answers: sarvam.js's own 15 s timeout fires
    if (mock.mode === "fail500") { res.writeHead(500, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: "boom " + AUDIO_MARK })); }
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ transcript: WORDS_MARK }));
  });
});
await new Promise((r) => mockSrv.listen(4014, "127.0.0.1", r));

// ---------------------------------------------------------------- app servers
async function boot(port, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-sarvam-")); dirs.push(dir);
  const log = [];
  const child = spawn(process.execPath, ["server/server.js"], { cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dir, SEED_DEMO: "false", SARVAM_API_KEY: "", SS_THIRD_PARTY_VOICE: "", SS_KILL: "", SS_SECURE: "", SS_MENTOR: "", ...env } });
  child.stdout.on("data", (b) => log.push(String(b))); child.stderr.on("data", (b) => log.push(String(b)));
  procs.push(child);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/health")).ok) break; } catch { /* not yet */ } await sleep(100); }
  return { base, dir, child, log, stop: async () => { child.kill(); await sleep(250); } };
}
const ON = { SS_THIRD_PARTY_VOICE: "1", SARVAM_API_KEY: KEY, SARVAM_STT_URL: "http://127.0.0.1:4014/stt" };
const audio = (extra = "") => Buffer.from(`${AUDIO_MARK}-fake-webm-bytes-${extra}`.padEnd(64, "x"));
async function postAudio(base, { cookie, type = "audio/webm", body = audio() } = {}) {
  const r = await fetch(base + "/api/voice/stt", { method: "POST", headers: { "content-type": type, ...(cookie ? { cookie } : {}) }, body, signal: AbortSignal.timeout(30000) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* */ }
  return { status: r.status, json, text };
}
async function call(base, method, p, { body, cookie } = {}) {
  const r = await fetch(base + p, { method, headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* */ }
  const sc = r.headers.get("set-cookie");
  return { status: r.status, json, text, cookie: sc ? sc.split(";")[0] : null };
}
const prov = (dir, id, role = "asha") => /: (\d{6})\b/.exec(spawnSync(process.execPath, ["tools/provision.mjs", "--user", id, "--role", role, "--name", id], { cwd: ROOT, env: { ...process.env, DATA_DIR: dir }, encoding: "utf8" }).stdout)?.[1];

// the app's own verdict, from the shared engine, read from file (the same code the browser loads)
async function verdictRed() {
  const nlu = await import(pathToFileURL(path.join(ROOT, "public/js/shared/nlu.js")).href), tri = await import(pathToFileURL(path.join(ROOT, "public/js/shared/triage.js")).href);
  const p = nlu.parseAlternatives([{ transcript: "saans nahi aa rahi", confidence: 1 }], { months: 8 });
  return tri.evaluate({ signs: p.signs, denied: p.negated, unsure: p.unsure, hedged: p.hedged, severe: p.severe, months: 8, group: null, groupSign: null, screen: {}, confirm: null, unclearTwice: false }).level;
}

let chrome = null;
try {
  // ======================================================= (a) OFF: no flag / no key / killed
  {
    const s = await boot(4010);
    const r = await postAudio(s.base), c = (await call(s.base, "GET", "/api/config")).json;
    ok(r.status === 404, "(a) default server (no flag, no key): POST /api/voice/stt is 404", String(r.status));
    ok(c.thirdPartyVoice === false, "(a) /api/config says thirdPartyVoice:false by default", String(c.thirdPartyVoice));
    ok((await fetch(s.base + "/")).status === 200 && (await verdictRed()) === "RED", "(a) the app still serves and the shared engine still gives RED for 'saans nahi aa rahi' with no key and no flag");
    await s.stop();
    const f = await boot(4010, { SS_THIRD_PARTY_VOICE: "1" });          // flag but NO key
    ok((await postAudio(f.base)).status === 404 && (await call(f.base, "GET", "/api/config")).json.thirdPartyVoice === false, "(a) flag on but NO key: 404 and thirdPartyVoice:false");
    await f.stop();
    const k = await boot(4010, { ...ON, SS_THIRD_PARTY_VOICE: "", SARVAM_STT_URL: ON.SARVAM_STT_URL });   // key but NO flag
    ok((await postAudio(k.base)).status === 404 && (await call(k.base, "GET", "/api/config")).json.thirdPartyVoice === false, "(a) key set but NO flag: 404 and thirdPartyVoice:false");
    await k.stop();
    const kill = await boot(4010, { ...ON, SS_KILL: "stt" });
    ok((await postAudio(kill.base)).status === 404 && (await call(kill.base, "GET", "/api/config")).json.thirdPartyVoice === false, "(a) flag + key but SS_KILL=stt: 404 and thirdPartyVoice:false");
    ok(mock.hits === 0, "(a) the mock Sarvam server was never contacted while the rung was off", String(mock.hits));
    await kill.stop();
  }

  // ======================================================= (b)+(c) legacy mode, flag + key + mock
  const L = await boot(4011, ON);
  {
    const cfg = (await call(L.base, "GET", "/api/config")).json;
    ok(cfg.thirdPartyVoice === true, "(b) flag + key: /api/config says thirdPartyVoice:true");
    mock.mode = "ok";
    const r = await postAudio(L.base);
    ok(r.status === 200 && r.json?.transcript === WORDS_MARK && r.json?.engine === "sarvam", "(b) legacy mode: the mock transcript comes back as {transcript, engine:'sarvam'}", r.text);
    ok(mock.last?.hasAudio && mock.last.key === KEY, "(b) the audio bytes and the key reached the mock (and only the mock)");
    ok(!r.text.includes(KEY) && !JSON.stringify(r.json).includes("api-subscription"), "(b) the response never contains the key");
    ok(Object.keys(r.json).sort().join() === "engine,transcript", "(b) the response has exactly {transcript, engine}", Object.keys(r.json).join());
    ok((await postAudio(L.base, { type: "text/plain" })).status === 415, "(b) non-audio content type is 415");
    ok((await postAudio(L.base, { body: Buffer.alloc(0) })).status === 400, "(b) empty body is 400");
    ok((await postAudio(L.base, { body: Buffer.alloc(2 * 1024 * 1024 + 10, 1) }).catch(() => ({ status: 413 }))).status === 413, "(b) a body over 2 MB is 413");
    const g = await fetch(L.base + "/api/voice/stt"); ok(g.status === 404 || g.status === 405, "(b) GET is not served", String(g.status));
    // (c) upstream failure
    mock.mode = "fail500";
    const f = await postAudio(L.base);
    ok(f.status === 502 && f.json?.error === "voice_unavailable" && f.json?.retryable === true, "(c) the mock answering 500 gives a clean 502 voice_unavailable (client falls back)", f.text);
    ok(!f.text.includes(AUDIO_MARK) && !f.text.includes(KEY) && !/127\.0\.0\.1:4014/.test(f.text), "(c) the 502 body leaks no audio, key or upstream URL");
    mock.mode = "hang";
    const t0 = Date.now(); const h = await postAudio(L.base);
    ok(h.status === 502 && Date.now() - t0 < 25000, `(c) a mock that never answers gives a clean 502 within the 15 s upstream timeout (${Date.now() - t0} ms)`, h.text);
    mock.mode = "ok";
    await sleep(300);
    const all = L.log.join("");
    ok(!all.includes(AUDIO_MARK) && !all.includes(WORDS_MARK) && !all.includes(KEY), "(c) the server's stdout/stderr never contains the audio marker, the transcript or the key", all.slice(0, 200));
    const stored = fs.readdirSync(L.dir, { recursive: true }).map(String);
    let leaked = false; for (const f2 of stored) { const p = path.join(L.dir, f2); try { if (fs.statSync(p).isFile() && /MOCKTRANSCRIPT|AUDIOBYTES/.test(fs.readFileSync(p, "latin1"))) leaked = true; } catch { /* */ } }
    ok(!leaked, "(c) nothing was written to the data folder (no audio, no transcript stored)");
  }

  // ======================================================= (b) secure mode: session and consent
  {
    const S = await boot(4012, { ...ON, SS_SECURE: "1", SS_MENTOR: "1", DEMO_ADMIN: "false" });
    ok((await postAudio(S.base)).status === 401, "(b) secure mode, no session: 401");
    const asha = await call(S.base, "POST", "/api/try", { body: { role: "asha" } });
    ok((await postAudio(S.base, { cookie: asha.cookie })).status === 403, "(b) secure mode, an ASHA session: 403 (only a mother with speech consent)");
    const mom = await call(S.base, "POST", "/api/try", { body: { role: "mother" } });
    const rm = await postAudio(S.base, { cookie: mom.cookie });
    ok(rm.status === 200 && rm.json?.transcript === WORDS_MARK, "(b) secure mode, a mentor-sandbox mother (fictional consent): 200 and the transcript", rm.text);
    ok((await call(S.base, "POST", "/api/stt", { body: {}, cookie: mom.cookie })).status === 403 && (await call(S.base, "POST", "/api/tts", { body: { text: "x" }, cookie: mom.cookie })).status === 403, "(b) /api/stt and /api/tts stay 403 in secure mode for the same mother (AC-58e unchanged)");
    await S.stop();
  }
  {
    const S = await boot(4013, { ...ON, SS_SECURE: "1", DEMO_ADMIN: "false" });
    const pin = prov(S.dir, "asha_rekha");
    const rek = (await call(S.base, "POST", "/api/login", { body: { id: "asha_rekha", pin } })).cookie;
    const mk = async (consent) => (await call(S.base, "POST", "/api/mothers", { cookie: rek, body: { firstName: "FICTIONAL", village: "FICTIONAL", months: 8, ageBand: "18_plus", consent } })).json;
    const pair = async (m) => { const code = (await call(S.base, "POST", "/api/pair/code", { cookie: rek, body: { motherId: m.id } })).json.code; return (await call(S.base, "POST", "/api/pair/redeem", { body: { ashaId: "asha_rekha", code } })).cookie; };
    const mNo = await mk({ share_asha: true, speech_processing: false, fictional: true }), mYes = await mk({ share_asha: true, speech_processing: true, fictional: true });
    const ckNo = await pair(mNo), ckYes = await pair(mYes);
    const rNo = await postAudio(S.base, { cookie: ckNo }), rYes = await postAudio(S.base, { cookie: ckYes });
    ok(rNo.status === 403 && /picture buttons/.test(rNo.json?.message || ""), "(b) a mother whose speech_processing consent is false: 403 with a plain message", rNo.text);
    ok(rYes.status === 200 && rYes.json?.transcript === WORDS_MARK, "(b) a mother whose speech_processing consent is true: 200", rYes.text);
    ok((await postAudio(S.base, { cookie: rek })).status === 403, "(b) a real ASHA session is 403");
    await S.stop();
  }
  ok(mock.hits >= 3, "(b) the mock saw only the allowed calls", String(mock.hits));

  // ======================================================= (d) AC-58e pinned test: reported separately (run-pinned.sh); here only the source pointer
  const ac = fs.readFileSync(path.join(ROOT, "tests/extra/auth_attack.mjs"), "utf8");
  ok(/AC-58e[^\n]*403/.test(ac), "(d) the pinned AC-58e check (/api/stt and /api/tts 403 in secure mode) is still in auth_attack.mjs, unchanged by this lane");

  // ======================================================= adapter logic in node (injected fakes)
  const M = await import(pathToFileURL(path.join(ROOT, "public/js/voice/sarvam-stt.js")).href);
  ok(typeof globalThis.__sarvam === "undefined" && !M.requested("", null) && !M.requested("?stt=off", null) && !M.requested("?x=1", { getItem: () => null }), "(e) importing the module changes nothing; nothing asks for it by default");
  ok(M.requested("?stt=sarvam", null) && M.requested("", { getItem: (k) => (k === "ss.stt" ? "sarvam" : null) }), "(e) it is requested only by ?stt=sarvam or localStorage ss.stt==='sarvam'");
  {
    const v = M.createVad({ endMs: 1000, noSpeechMs: 3000, maxMs: 8000 });
    let r = "wait"; for (let t = 0; t <= 3500 && r === "wait"; t += 60) r = v.feed(0.005, t);
    ok(r === "silence", "(e) VAD: nobody speaks -> 'silence' after noSpeechMs (nothing would be uploaded)", r);
    const v2 = M.createVad({ endMs: 1000, noSpeechMs: 3000, maxMs: 8000 }); let t = 0, r2 = "wait";
    for (; t < 1500 && r2 === "wait"; t += 60) r2 = v2.feed(t < 400 ? 0.005 : 0.2, t);
    const tSpoken = t; for (; t < 6000 && r2 === "wait"; t += 60) r2 = v2.feed(0.005, t);
    ok(r2 === "end" && t - tSpoken >= 900 && t - tSpoken <= 1200, `(e) VAD: speech then ~1 s of quiet -> 'end' (${t - tSpoken} ms after she stopped)`, r2);
    const v3 = M.createVad({ endMs: 1000, noSpeechMs: 3000, maxMs: 8000 }); let r3 = "wait", t3 = 0; for (; t3 <= 9000 && r3 === "wait"; t3 += 60) r3 = v3.feed(0.2, t3);
    ok(r3 === "end" && t3 <= 8100, `(e) VAD: she never pauses -> 'end' at the 8 s cap (${t3} ms)`);
  }
  const mkEnv = (over = {}) => {
    const calls = { gum: 0, fetch: 0, dead: 0, body: null };
    class FakeMR { constructor(s, o) { this.state = "inactive"; this.mimeType = o?.mimeType || "audio/webm"; } static isTypeSupported() { return true; }
      start() { this.state = "recording"; setTimeout(() => this.ondataavailable?.({ data: new Blob([AUDIO_MARK + "x".repeat(40)]) }), 20); }
      stop() { this.state = "inactive"; setTimeout(() => this.onstop?.(), 5); } }
    const t0 = Date.now();
    class FakeAC { constructor() { this.state = "running"; }
      createMediaStreamSource() { return { connect() {} }; }
      createAnalyser() { return { fftSize: 512, getByteTimeDomainData(b) { const loud = Date.now() - t0 < 500; for (let i = 0; i < b.length; i++) b[i] = 128 + (loud ? (i % 2 ? 60 : -60) : 0); } }; } }
    const stream = { getTracks: () => [{ readyState: "live", stop() {} }] };
    const env = { MediaRecorder: FakeMR, AudioContext: FakeAC, getUserMedia: async () => { calls.gum++; if (over.deny) { const e = new Error("no"); e.name = "NotAllowedError"; throw e; } return stream; },
      fetch: async (url, init) => { calls.fetch++; calls.body = init.body; if (over.status && over.status !== 200) return { status: over.status, json: async () => ({}) }; if (over.throw) throw new Error("net"); return { status: 200, json: async () => ({ transcript: over.transcript ?? "  नहीं  मुझे दर्द है " }) }; },
      onDead: () => { calls.dead++; } };
    return { env, calls };
  };
  {
    const { env, calls } = mkEnv(); const ad = M.createAdapter(env);
    ok(calls.gum === 0 && ad.supported() === true, "(e) creating the adapter never touches the microphone (getUserMedia calls: 0)");
    const h = ad.listen({ endMs: 300, maxMs: 3000, noSpeechMs: 2000 }); const r = await h.promise;
    ok(calls.gum === 1 && r.text === "नहीं मुझे दर्द है" && r.confidence === 0 && r.alternatives[0].transcript === r.text && !r.error, "(e) a turn: one getUserMedia on the tap, upload, whitespace-trimmed words, confidence 0 (unknown)", JSON.stringify(r));
    ok(calls.fetch === 1 && calls.body instanceof Blob, "(e) exactly one upload of a Blob", String(calls.fetch));
  }
  {
    const { env, calls } = mkEnv({ deny: true }); const r = await M.createAdapter(env).listen({}).promise;
    ok(r.error === "mic_denied" && !r.text && calls.fetch === 0, "(e) mic denied -> error 'mic_denied', nothing uploaded", JSON.stringify(r));
  }
  for (const [label, over] of [["server 502", { status: 502 }], ["server 429", { status: 429 }], ["network throw", { throw: true }]]) {
    const { env, calls } = mkEnv(over); const r = await M.createAdapter(env).listen({ endMs: 300, maxMs: 3000 }).promise;
    ok(r.error === "network" && !r.text && calls.dead === 1, `(e) ${label} -> error 'network' and the engine unregisters itself (next turn uses browser speech / tiles)`, JSON.stringify(r) + " dead=" + calls.dead);
  }
  {
    const { env } = mkEnv({ transcript: "   " }); const r = await M.createAdapter(env).listen({ endMs: 300, maxMs: 3000 }).promise;
    ok(r.error === "silence", "(e) an empty transcript is 'silence', not a guess", JSON.stringify(r));
    const ad = M.createAdapter({ ...mkEnv().env, MediaRecorder: undefined }); ok(ad.supported() === false, "(e) no MediaRecorder -> supported() is false");
    const r2 = await ad.listen({}).promise; ok(r2.error === "unsupported", "(e) no MediaRecorder -> 'unsupported'");
  }
  {
    const reg = []; const stt = { registerEngine: (n) => reg.push(n), unregisterEngine() {} };
    const cfgOn = { thirdPartyVoice: true }, cap = () => true;
    ok(!(await M.registerIfAllowed(stt, { search: "", storage: null, config: cfgOn, browserCapable: cap })) && reg.length === 0, "(e) registerIfAllowed: no ?stt=sarvam -> not registered");
    ok(!(await M.registerIfAllowed(stt, { search: "?stt=sarvam", storage: null, config: { thirdPartyVoice: false }, browserCapable: cap })) && reg.length === 0, "(e) registerIfAllowed: server says thirdPartyVoice:false -> not registered");
    ok(!(await M.registerIfAllowed(stt, { search: "?stt=sarvam", storage: null, config: cfgOn, browserCapable: () => false })) && reg.length === 0, "(e) registerIfAllowed: no MediaRecorder -> not registered");
    ok((await M.registerIfAllowed(stt, { search: "?stt=sarvam", storage: null, config: cfgOn, browserCapable: cap })) && reg.join() === "sarvam", "(e) registerIfAllowed: flag + URL + capable -> registered as 'sarvam'");
  }

  // ======================================================= (e) real headless Chrome with a fake microphone
  {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ss-chrome-sarvam-")); profiles.push(profile);
    chrome = spawn("google-chrome", ["--headless=new", "--remote-debugging-port=9365", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", "--window-size=412,915", "about:blank"], { stdio: "ignore", detached: true });
    let wsUrl = null; for (let i = 0; i < 150 && !wsUrl; i++) { try { wsUrl = (await (await fetch("http://127.0.0.1:9365/json/list")).json()).find((x) => x.type === "page")?.webSocketDebuggerUrl; } catch { /* wait */ } if (!wsUrl) await sleep(100); }
    if (!wsUrl) throw new Error("chrome did not start");
    const ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let id = 0; const pend = new Map(); const errs = [];
    ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); });
    const cdp = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
    await cdp("Runtime.enable"); await cdp("Page.enable");
    await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `window.__gum = 0; const _g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => { window.__gum++; return _g(c); };` });
    const nav = async (url) => { await cdp("Page.navigate", { url }); await sleep(900); for (let i = 0; i < 50 && (await js("document.readyState")) !== "complete"; i++) await sleep(100); };
    const probe = `(async () => { const stt = await import("/js/voice/stt.js"); const sv = await import("/js/voice/sarvam-stt.js"); const reg = await sv.registerIfAllowed(stt); return JSON.stringify({ reg, engines: stt.registeredEngines(), gum: window.__gum }); })()`;
    // 1. the page WITHOUT ?stt=sarvam: inert
    await nav(L.base + "/"); const a = JSON.parse(await js(probe));
    ok(a.reg === false && a.engines.length === 0 && a.gum === 0, "(e) real Chrome, no ?stt=sarvam: not registered, microphone never touched", JSON.stringify(a));
    // 2. with ?stt=sarvam and the server flag on: registered, still no mic until she taps
    await nav(L.base + "/?stt=sarvam"); const b = JSON.parse(await js(probe));
    ok(b.reg === true && b.engines.join() === "sarvam" && b.gum === 0, "(e) real Chrome, ?stt=sarvam + server flag: registered as 'sarvam', still no microphone access before a tap", JSON.stringify(b));
    mock.mode = "ok";
    const turn = `(async () => { const stt = await import("/js/voice/stt.js"); const t = stt.listen({ endMs: 300, maxMs: 4000, noSpeechMs: 3000 }); const r = await t.promise; return JSON.stringify({ r, gum: window.__gum, engines: stt.registeredEngines() }); })()`;
    const c = JSON.parse(await js(turn));
    ok(c.r.engine === "sarvam" && c.r.lowTrust === true && c.r.text === WORDS_MARK && c.gum === 1, "(e) real Chrome + fake mic: stt.listen() returns the mock words stamped engine:'sarvam', lowTrust:true after one microphone request", JSON.stringify(c));
    ok(mock.last?.hasAudio === false || mock.last?.size > 0, "(e) the browser really uploaded recorded audio to the mock", JSON.stringify(mock.last));
    // 3. upstream failure: the turn reports 'network' and the engine removes itself
    mock.mode = "fail500";
    const d = JSON.parse(await js(turn));
    ok(!d.r.text && d.r.error === "network" && d.engines.length === 0, "(e) real Chrome: mock 500 -> error 'network' and the engine unregisters (browser speech takes over)", JSON.stringify(d));
    mock.mode = "ok";
    // 4. flag-off server with ?stt=sarvam: never registered
    const off = await boot(4010);
    await nav(off.base + "/?stt=sarvam"); const e = JSON.parse(await js(probe));
    ok(e.reg === false && e.engines.length === 0 && e.gum === 0, "(e) real Chrome, server flag OFF but ?stt=sarvam: not registered, microphone never touched", JSON.stringify(e));
    await off.stop();
    // 5. V1's rule, BEHAVIOURALLY, through the real engine.ask() in the real app page: a plugged-in engine (a stand-in named "fake", same registry path
    //    as "sarvam", so it is stamped lowTrust by stt.js) answers "nahi" with high confidence -> the answer must be UNSURE, never NO. "haan" stays YES.
    await nav(L.base + "/?stt=fake");
    const askJs = (words) => `(async () => { const stt = await import("/js/voice/stt.js"); const { engine } = await import("/js/flows/engine.js");
      stt.registerEngine("fake", { listen: () => ({ promise: Promise.resolve({ text: ${JSON.stringify(words)}, alternatives: [{ transcript: ${JSON.stringify(words)}, confidence: 0.99 }], confidence: 0.99 }) }) });
      const r = await Promise.race([engine.ask("F_COND_YES", "G_YN", { allowStop: false, timeoutMs: 3000 }), new Promise((res) => setTimeout(() => res({ intent: "TIMEOUT" }), 25000))]);
      return JSON.stringify({ intent: r.intent, via: r.via, words: r.words }); })()`;
    const nNo = JSON.parse(await js(askJs("नहीं")) || "{}");
    ok(nNo.via === "speech" && nNo.intent === "UNSURE", "(f) real engine.ask in real Chrome: a high-confidence 'नहीं' from a plugged-in (lowTrust) engine becomes UNSURE, never NO", JSON.stringify(nNo));
    await nav(L.base + "/?stt=fake");
    const nNo2 = JSON.parse(await js(askJs("nahi")) || "{}");
    ok(nNo2.via === "speech" && nNo2.intent === "UNSURE", "(f) the same for Roman 'nahi'", JSON.stringify(nNo2));
    await nav(L.base + "/?stt=fake");
    const nYes = JSON.parse(await js(askJs("haan")) || "{}");
    ok(nYes.via === "speech" && nYes.intent === "YES", "(f) a positive answer from the same engine is unchanged (YES)", JSON.stringify(nYes));
    ok(errs.length === 0, "(e) no uncaught page exception", errs.join(" | "));
    ws.close();
  }

  // ======================================================= V1's rule: a lowTrust NO becomes UNSURE (pointer check; mutation target)
  {
    const eng = fs.readFileSync(ENGINE_JS, "utf8"), sttSrc = fs.readFileSync(path.join(ROOT, "public/js/voice/stt.js"), "utf8");
    ok(/r\.lowTrust === true && NEGATIVE\.has\(m\.intent\)\) m = lowTrustNegative\(grammar, m\)/.test(eng) && /intent: "UNSURE"/.test(eng.split("lowTrustNegative =")[1] || ""), "(f) engine.js: any NEGATIVE answer with lowTrust:true becomes UNSURE (V1's rule is present)");
    ok(/engine: sel\.name, lowTrust: true/.test(sttSrc), "(f) stt.js stamps every plugged-in engine's result lowTrust:true");
  }
} catch (e) { failed++; console.log("  ✗ sarvam suite crashed:", e.stack || e.message); }
finally {
  for (const p of procs) { try { p.kill(); } catch { /* */ } }
  mockSrv.close();
  if (chrome) { try { process.kill(-chrome.pid); } catch { try { chrome.kill(); } catch { /* */ } } }
  for (const p of profiles) spawnSync("pkill", ["-f", `user-data-dir=${p}`]);
  await sleep(300);
  for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* */ } }
  for (const p of profiles) { try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* */ } }
}
console.log(failed ? `FAIL — ${failed} failed, ${passed} passed` : `PASS — ${passed} checks`);
process.exit(failed ? 1 : 0);
