// Garmin to Training. Runs in the free Scriptable app on this iPad.
// It reads your own Garmin Connect data with your personal key and copies it, ready to paste into Training.
// The key is kept in the iPad's Keychain. Data goes from Garmin to this iPad only. Nothing is uploaded.
const BASE = "https://personal.connectapi.garmin.com", STORE = "training-garmin-keys", DAYS = 84;
const people = () => Keychain.contains(STORE) ? JSON.parse(Keychain.get(STORE)) : {};
const save = p => Keychain.set(STORE, JSON.stringify(p));
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const ok = v => typeof v === "number" && isFinite(v) && v > 0;

async function say(title, message) { const a = new Alert(); a.title = title; a.message = message; a.addAction("OK"); await a.presentAlert(); }

async function addPerson(name) {
  const a = new Alert();
  a.title = name ? "New key for " + name : "Add a person";
  a.message = "Paste the personal key from Garmin Connect. It stays on this iPad.";
  if (!name) a.addTextField("Name");
  a.addSecureTextField("Garmin key");
  a.addAction("Save"); a.addCancelAction("Cancel");
  if (await a.presentAlert() < 0) return null;
  const n = name || a.textFieldValue(0).trim(), k = a.textFieldValue(name ? 0 : 1).trim();
  if (!n || !k) { await say("Nothing saved", "Please enter both the name and the key."); return null; }
  const p = people(); p[n] = k; save(p); return n;
}

async function call(path, headers, method) {
  const r = new Request(BASE + path);
  r.method = method || "GET"; r.headers = headers; r.timeoutInterval = 30;
  const text = await r.loadString(), code = r.response.statusCode;
  if (code < 200 || code > 299) { const e = new Error("Garmin answered " + code); e.code = code; throw e; }
  return text;
}

async function fetchAll(name) {
  const token = (await call("/personalapitoken-service/personal-api/personal-api-key/token", { Authorization: "ApiKey " + people()[name] }, "POST")).trim().replace(/^"|"$/g, "");
  const h = { Authorization: "Bearer " + token, Accept: "application/json" }, days = {}, acts = {}, missed = [];
  const put = (d, k, v) => { if (/^\d{4}-\d\d-\d\d$/.test(d || "") && ok(v)) (days[d] = days[d] || {})[k] = Math.round(v * 100) / 100; };
  const part = async (label, f) => { try { await f(); } catch (e) { if (e.code === 401 || e.code === 403 || e.code === 429) throw e; missed.push(label); } };
  await part("steps and heart rate", async () => {
    const j = JSON.parse(await call("/usersummary-service/v2/dailysummaries?startDate=" + ago(DAYS - 1) + "&endDate=" + ago(0), h));
    for (const x of j.data || []) {
      put(x.calendarDate, "rhr", x.heartRate && x.heartRate.restingValue);
      put(x.calendarDate, "steps", x.movement && x.movement.steps && x.movement.steps.value);
      put(x.calendarDate, "stress", x.stress && x.stress.avgLevel);
    }
  });
  for (let b = DAYS; b > 0; b -= 28) {
    const from = ago(b - 1), to = ago(b - 28);
    await part("sleep", async () => {
      for (const x of JSON.parse(await call("/sleep-service/sleep/dailySleepSummariesByDate?startDate=" + from + "&endDate=" + to, h)) || []) {
        put(x.calendarDate, "sleep", x.sleepTimeSeconds / 3600);
        put(x.calendarDate, "score", x.sleepScores && x.sleepScores.overall && x.sleepScores.overall.value);
      }
    });
    await part("HRV", async () => {
      const j = JSON.parse(await call("/hrv-service/hrv/daily/" + from + "/" + to, h));
      for (const x of (j && j.hrvSummaries) || []) put(x.calendarDate, "hrv", x.lastNightAvg);
    });
  }
  await part("activities", async () => {
    for (const x of JSON.parse(await call("/activitylist-service/activities/search/activities?start=0&limit=99&startDate=" + ago(DAYS - 1) + "&endDate=" + ago(0), h)) || [])
      if (x.activityId && x.startTimeLocal) acts["a" + x.activityId] = { d: x.startTimeLocal.slice(0, 10), t: (x.activityType && x.activityType.typeKey) || "other", min: Math.round((x.duration || 0) / 6) / 10, km: Math.round((x.distance || 0) / 10) / 100, hr: Math.round(x.averageHR || 0) };
  });
  return { app: "training-garmin", v: 1, who: name, days, acts, missed: [...new Set(missed)] };
}

async function main() {
  let names = Object.keys(people()), who;
  if (!names.length) who = await addPerson();
  else {
    const a = new Alert(); a.title = "Get Garmin data for";
    names.forEach(n => a.addAction(n)); a.addAction("Add a person"); a.addDestructiveAction("Remove saved keys"); a.addCancelAction("Cancel");
    const i = await a.presentAlert();
    if (i < 0) return;
    if (i === names.length + 1) { Keychain.remove(STORE); return say("Removed", "The saved keys are gone from this iPad."); }
    who = i < names.length ? names[i] : await addPerson();
  }
  if (!who) return;
  for (let tries = 0; tries < 2; tries++) {
    try {
      const d = await fetchAll(who), n = Object.keys(d.days).length;
      if (!n && !Object.keys(d.acts).length) return say("No data found", "Garmin returned nothing for the last 12 weeks. Sync the watch, then try again.");
      Pasteboard.copyString(JSON.stringify(d));
      return say("Ready for " + who, n + " days and " + Object.keys(d.acts).length + " activities copied." + (d.missed.length ? " Garmin did not send: " + d.missed.join(", ") + "." : "") + " Open Training and tap Paste from Garmin.");
    } catch (e) {
      if (e.code === 401 || e.code === 403) { if (!(await addPerson(who))) return; continue; }
      return say("That did not work", e.code === 429 ? "Garmin is asking for a pause. Try again in a few minutes." : "Check the internet and try again. (" + e.message + ")");
    }
  }
  return say("Garmin did not accept the key", "Make a new key in Garmin Connect, then run this again.");
}
await main();
Script.complete();
