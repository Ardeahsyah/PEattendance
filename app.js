import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, query, where, onSnapshot, addDoc, deleteDoc, doc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* 1) PASTE YOUR FIREBASE CONFIG HERE (Firebase console > Project settings > Your apps > Web app) */
// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBoE3mMlt_BtmIpWek3kkg2F7j9nJAWvak",
  authDomain: "pe-leave.firebaseapp.com",
  projectId: "pe-leave",
  storageBucket: "pe-leave.firebasestorage.app",
  messagingSenderId: "397866741972",
  appId: "1:397866741972:web:d340d0681b7a7bffbc4b41"
};

const db = getFirestore(initializeApp(firebaseConfig));
const leave = collection(db, "leave");

const CATS = ["Training", "AL", "EL", "CL", "MBL", "MC", "WFH"];
const GROUPS = [
  ["📗 Training/ Conference", ["Training"], "📗*Training/ Conference*"],
  ["🌎 AL/EL/CL 🌏", ["AL", "EL", "CL"], "🌎 *AL/EL/CL*🌏"],
  ["🚦 MBL 🚦", ["MBL"], "🚦*MBL*🚦"],
  ["🏥 Hospitalized/MC leave", ["MC"], "🏥 *Hospitalized/MC leave* :"],
  ["🏡 WFH", ["WFH"], "🏡 *WFH*"]
];

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, "0");
const now = new Date();
let ym = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
let cat = null, entries = [], unsub = null;

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};
$("name").value = store.get("pe_name") || "";

/* ---------- form ---------- */
CATS.forEach(c => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "chip"; b.textContent = c;
  b.setAttribute("aria-pressed", "false");
  b.onclick = () => {
    cat = c;
    [...$("chips").children].forEach(x => x.setAttribute("aria-pressed", x === b));
    $("evwrap").hidden = c !== "Training";
    check();
  };
  $("chips").appendChild(b);
});
["name", "s", "e"].forEach(id => $(id).addEventListener("input", check));
function check() { $("submit").disabled = !(cat && $("name").value.trim() && $("s").value); }

/* ---------- formatting ---------- */
const dm = iso => iso.slice(8, 10) + "/" + iso.slice(5, 7);
function line(e) {
  const t = e.cat === "Training" ? (e.event || "Training") : e.cat;
  const dates = e.end && e.end !== e.start ? `${dm(e.start)} - ${dm(e.end)}` : dm(e.start);
  if (e.half) return `${e.name} - ${t} ${dates} (${e.cat === "WFH" ? "0.5 " : "1/2 "}${e.half})`;
  return `${e.name} - ${t} (${dates})`;
}
function monthDate() { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1); }
function summary(list) {
  const head = monthDate().toLocaleDateString("en-GB", { month: "short", year: "numeric" }).toUpperCase();
  let out = `*PE LEAVE*\n\n🌹*${head}*🌸\n`;
  GROUPS.forEach(([, cs, title]) => {
    const items = list.filter(e => cs.includes(e.cat));
    out += `\n\n${title}\n`;
    if (!items.length) out += "-\n";
    items.forEach((e, i) => { out += `${i + 1}. ${line(e)}\n`; });
  });
  const link = location.origin + location.pathname;
  return out.trim() + `\n\n\n🔗 *Update your leave here:*\n${link}`;
}
const waUrl = t => "https://wa.me/?text=" + encodeURIComponent(t);

/* ---------- board ---------- */
function render() {
  $("mlabel").textContent = monthDate().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const b = $("board"); b.textContent = "";
  if (!entries.length) {
    const p = document.createElement("p"); p.className = "empty";
    p.textContent = "No entries this month. Add the first one above."; b.appendChild(p);
  }
  GROUPS.forEach(([title, cs]) => {
    const items = entries.filter(e => cs.includes(e.cat));
    if (!items.length) return;
    const g = document.createElement("div"); g.className = "grp"; g.textContent = title; b.appendChild(g);
    items.forEach(e => {
      const r = document.createElement("div"); r.className = "row";
      const t = document.createElement("span"); t.textContent = line(e);
      const x = document.createElement("button");
      x.className = "x"; x.textContent = "✕"; x.setAttribute("aria-label", "Delete entry");
      x.onclick = async () => {
        if (!x.classList.contains("armed")) {          // first tap: ask to confirm
          x.classList.add("armed"); x.textContent = "Delete?";
          setTimeout(() => { x.classList.remove("armed"); x.textContent = "✕"; }, 3000);
          return;
        }
        try { await deleteDoc(doc(db, "leave", e.id)); }
        catch { $("msg").textContent = "Couldn’t delete. Check your connection and try again."; }
      };
      r.append(t, x); b.appendChild(r);
    });
  });
  $("wa2").href = waUrl(summary(entries));
  $("wa").href = waUrl(summary(entries));
}

function subscribe() {
  if (unsub) unsub();
  unsub = onSnapshot(query(leave, where("month", "==", ym)), snap => {
    entries = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
    render();
  }, () => { $("board").textContent = "Couldn’t load entries. Check the Firebase setup."; });
}
function shift(n) {
  const d = new Date(monthDate().getFullYear(), monthDate().getMonth() + n, 1);
  ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  entries = []; render(); subscribe();
}
$("prev").onclick = () => shift(-1);
$("next").onclick = () => shift(1);

/* ---------- save ---------- */
$("submit").onclick = async () => {
  const name = $("name").value.trim(), start = $("s").value;
  let end = $("e").value;
  if (end && end < start) { $("msg").textContent = "The “To” date is before the “From” date."; return; }
  if (end === start) end = "";
  const half = end ? "" : $("h").value;
  $("submit").disabled = true; $("msg").textContent = "Saving…";
  try {
    await addDoc(leave, {
      name, cat, event: cat === "Training" ? $("ev").value.trim() : "",
      start, end, half, month: start.slice(0, 7), created: Date.now()
    });
    store.set("pe_name", name);
    if (start.slice(0, 7) !== ym) { ym = start.slice(0, 7); subscribe(); }
    $("msg").textContent = "Saved. Tap below to post the updated list in the group.";
    $("wa").hidden = false;
  } catch {
    $("msg").textContent = "Couldn’t save. Check your connection and try again.";
  }
  check();
};

render();
subscribe();
