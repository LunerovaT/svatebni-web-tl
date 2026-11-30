import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase.js";
import { reportError } from "../reportError.js";
import { SLEEP_OPTIONS } from "../rsvpFields.js";

// Úprava odpovědi hosta organizátorem (např. host napíše změnu, nebo za něj někdo přihlásil osobu, která pak poslala vlastní odpověď).
// E-mail se neupravuje: podle něj host vidí svou odpověď v profilu.
const inp = { fontFamily: "'IBM Plex Sans'", fontSize: 13.5, padding: "6px 8px", border: "1px solid rgba(0,0,0,.15)", background: "#fff" };
const lbl = { display: "block", fontSize: 11.5, color: "#93713c", margin: "0 0 3px" };
const row = { display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 10 };
const field = { display: "flex", flexDirection: "column", minWidth: 150, flex: "1 1 150px" };

function Sleep({ value, rank, onChange, guest }) {
  return (
    <div style={field}>
      <span style={lbl}>Přespání</span>
      <select style={inp} value={value || "ano"} onChange={(e) => onChange({ sleep: e.target.value })}>
        <option value="ano">{guest ? "Chce přespat" : "Přespí"}</option>
        <option value="ne">Nepřespí</option>
      </select>
      {value !== "ne" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 4 }}>
          {SLEEP_OPTIONS.map(([k, label]) => (
            <label key={k} style={{ fontSize: 12.5, display: "flex", gap: 6 }}>
              <input type="checkbox" checked={(rank || []).includes(k)}
                onChange={() => onChange({ sleepRank: (rank || []).includes(k) ? rank.filter((x) => x !== k) : [...(rank || []), k] })} />
              {label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function Travel({ value, from, onChange, guest }) {
  return (
    <div style={field}>
      <span style={lbl}>Doprava</span>
      <select style={inp} value={value || (guest ? "same" : "auto")} onChange={(e) => onChange({ travel: e.target.value })}>
        {guest && <option value="same">Jede s hlavní osobou</option>}
        <option value="auto">Autem</option>
        <option value="odvoz">Potřebuje odvoz</option>
        <option value="jinak">Jinak</option>
      </select>
      {value === "odvoz" && <input style={{ ...inp, marginTop: 4 }} maxLength={120} placeholder="Odkud" value={from || ""} onChange={(e) => onChange({ travelFrom: e.target.value })} />}
    </div>
  );
}

export default function RsvpEditor({ r, player, onClose }) {
  const [f, setF] = useState(() => ({
    name: r.name || "", attending: r.attending || "ano", wantsGame: r.wantsGame || "ano",
    sleep: r.sleep || "ano", sleepRank: r.sleepRank || [], travel: r.travel || "auto", travelFrom: r.travelFrom || "",
    diet: r.diet || "", comment: r.comment || "",
    guests: (r.guests || []).map((g) => ({ name: "", sleep: "ano", sleepRank: [], travel: "same", travelFrom: "", diet: "", wantsGame: "ne", ...g })),
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const setGuest = (i, p) => setF((x) => ({ ...x, guests: x.guests.map((g, j) => (j === i ? { ...g, ...p } : g)) }));

  const save = async () => {
    if (!f.name.trim()) { setErr("Jméno nesmí být prázdné."); return; }
    if (f.guests.some((g) => !g.name.trim())) { setErr("Doplňte jména všech osob, nebo je odeberte."); return; }
    setErr(""); setBusy(true);
    const yes = f.attending === "ano";
    const patch = {
      name: f.name.trim().slice(0, 120), attending: f.attending, wantsGame: f.wantsGame,
      sleep: yes ? f.sleep : "ne", sleepRank: yes && f.sleep === "ano" ? f.sleepRank : [],
      travel: f.travel, travelFrom: f.travel === "odvoz" ? f.travelFrom.trim().slice(0, 120) : "",
      diet: f.diet.trim().slice(0, 300), comment: f.comment.trim().slice(0, 1000),
      guests: yes ? f.guests.slice(0, 8).map((g) => ({
        name: g.name.trim().slice(0, 120), sleep: g.sleep, sleepRank: g.sleep === "ano" ? g.sleepRank : [],
        travel: g.travel, travelFrom: g.travel === "odvoz" ? (g.travelFrom || "").trim().slice(0, 120) : "", diet: (g.diet || "").trim().slice(0, 300),
        wantsGame: g.wantsGame === "ano" ? "ano" : "ne",
      })) : [],
    };
    try {
      await updateDoc(doc(db, "rsvps", r.id), patch);
      // stejné jméno a volbu hry propsat i do herního profilu hosta (pokud ho má)
      if (player && (player.name !== patch.name || player.wantsGame !== patch.wantsGame)) {
        await updateDoc(doc(db, "players", player.id), { name: patch.name, wantsGame: patch.wantsGame });
      }
      onClose();
    } catch (e) { reportError(e, "Uložení odpovědi"); setBusy(false); }
  };

  return (
    <div style={{ border: "1px solid rgba(147,113,60,.35)", background: "#fffdf8", padding: "14px 16px", marginBottom: 12 }}>
      <p style={{ margin: "0 0 10px", fontWeight: 600 }}>Upravit odpověď <span style={{ fontWeight: 400, color: "#6b6153", fontSize: 13 }}>({r.contact})</span></p>
      <div style={row}>
        <div style={field}><span style={lbl}>Jméno a příjmení</span><input style={inp} maxLength={120} value={f.name} onChange={(e) => set({ name: e.target.value })} /></div>
        <div style={field}><span style={lbl}>Účast</span>
          <select style={inp} value={f.attending} onChange={(e) => set({ attending: e.target.value })}><option value="ano">Přijde</option><option value="ne">Nepřijde</option></select></div>
        <div style={field}><span style={lbl}>Hra</span>
          <select style={inp} value={f.wantsGame} onChange={(e) => set({ wantsGame: e.target.value })}><option value="ano">Hraje</option><option value="ne">Nehraje</option></select></div>
      </div>
      {f.attending === "ano" && (
        <>
          <div style={row}>
            <Sleep value={f.sleep} rank={f.sleepRank} onChange={set} />
            <Travel value={f.travel} from={f.travelFrom} onChange={set} />
            <div style={field}><span style={lbl}>Dietní omezení</span><input style={inp} maxLength={300} value={f.diet} onChange={(e) => set({ diet: e.target.value })} placeholder="žádné" /></div>
          </div>
          <p style={{ ...lbl, marginTop: 6 }}>Další osoby ({f.guests.length})</p>
          {f.guests.map((g, i) => (
            <div key={i} style={{ borderTop: "1px dashed rgba(0,0,0,.15)", paddingTop: 8, marginBottom: 8 }}>
              <div style={row}>
                <div style={field}><span style={lbl}>Jméno</span><input style={inp} maxLength={120} value={g.name} onChange={(e) => setGuest(i, { name: e.target.value })} /></div>
                <Sleep guest value={g.sleep} rank={g.sleepRank} onChange={(p) => setGuest(i, p)} />
                <Travel guest value={g.travel} from={g.travelFrom} onChange={(p) => setGuest(i, p)} />
                <div style={field}><span style={lbl}>Dietní omezení</span><input style={inp} maxLength={300} value={g.diet || ""} onChange={(e) => setGuest(i, { diet: e.target.value })} placeholder="žádné" /></div>
                <div style={field}><span style={lbl}>Hra</span>
                  <select style={inp} value={g.wantsGame || "ne"} onChange={(e) => setGuest(i, { wantsGame: e.target.value })}><option value="ano">Hraje</option><option value="ne">Nehraje</option></select></div>
              </div>
              <button type="button" className="btn" style={{ fontSize: 12.5, padding: "5px 10px" }}
                onClick={() => setF((x) => ({ ...x, guests: x.guests.filter((_, j) => j !== i) }))}>Odebrat osobu</button>
            </div>
          ))}
          {f.guests.length < 8 && <button type="button" className="btn" style={{ fontSize: 12.5, padding: "5px 10px" }}
            onClick={() => setF((x) => ({ ...x, guests: [...x.guests, { name: "", sleep: "ano", sleepRank: [], travel: "same", travelFrom: "", diet: "", wantsGame: "ano" }] }))}>+ Přidat osobu</button>}
        </>
      )}
      <div style={{ ...field, marginTop: 10 }}><span style={lbl}>Vzkaz</span><textarea rows={2} style={{ ...inp, resize: "vertical" }} maxLength={1000} value={f.comment} onChange={(e) => set({ comment: e.target.value })} /></div>
      {err && <p role="alert" style={{ color: "#a8342a", fontSize: 13.5, margin: "8px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button type="button" className="btn" style={{ background: "#221D16", color: "#FBF9F5" }} disabled={busy} onClick={save}>{busy ? "Ukládám…" : "Uložit změny"}</button>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Zrušit</button>
      </div>
    </div>
  );
}
