import { useEffect, useRef, useState } from "react";
import { toWav } from "./audio";
import Report from "./Report";

async function api(path, data) {
  const body = new FormData();
  Object.entries(data || {}).forEach(([k, v]) => body.append(k, v));
  const res = await fetch("/api/" + path, { method: "POST", body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof json.detail === "string" ? json.detail : "Server unreachable. Is the backend running?");
  return json;
}

const mood = (c) =>
  c < 30 ? ["Upset", "bg-amber"] : c < 60 ? ["Wary", "bg-amber"] : c < 80 ? ["Softening", "bg-cardigan"] : ["At ease", "bg-sage"];

export default function App() {
  const [sid, setSid] = useState(null);
  const [messages, setMessages] = useState([]);
  const [comfort, setComfort] = useState(45);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [safety, setSafety] = useState(false);
  const [report, setReport] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [level, setLevel] = useState("standard");
  const [handsFree, setHandsFree] = useState(false);
  const [status, setStatus] = useState(null);
  const [past, setPast] = useState([]);
  const listen = useRef(null);
  const hands = useRef(false);
  hands.current = handsFree;
  const recorder = useRef(null);
  const [speaking, setSpeaking] = useState(false);
  const voice = useRef(null);
  const session = useRef(null);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages, busy]);

  useEffect(() => {
    fetch("/api/check").then((r) => r.json()).then(setStatus)
      .catch(() => setStatus({ ok: false, detail: "The backend is not running." }));
  }, []);
  useEffect(() => { fetch("/api/history").then((r) => r.json()).then(setPast).catch(() => {}); }, [report, safety]);
  const hush = () => {
    voice.current?.stop();
    setSpeaking(false);
    speechSynthesis.cancel();
  };
  async function play(text, reopen = true) {
    hush();
    const next = () => reopen && hands.current && listen.current();
    const abort = new AbortController(), ctx = new AudioContext();
    let stopped = false;
    const stop = () => { if (!stopped) { stopped = true; abort.abort(); ctx.close(); } };
    voice.current = { stop };
    let at = 0;
    try {
      const res = await fetch("/api/speak?session_id=" + session.current, { signal: abort.signal });
      if (!res.ok) throw new Error();
      const reader = res.body.getReader();
      let rest = new Uint8Array(0);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const bytes = new Uint8Array(rest.length + value.length);
        bytes.set(rest); bytes.set(value, rest.length);
        const count = Math.floor(bytes.length / 2);
        rest = bytes.slice(count * 2);
        if (!count) continue;
        const view = new DataView(bytes.buffer), buffer = ctx.createBuffer(1, count, 24000);
        const out = buffer.getChannelData(0);
        for (let i = 0; i < count; i++) out[i] = view.getInt16(i * 2, true) / 32768;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        at = Math.max(at, ctx.currentTime + 0.05);
        source.start(at);
        setSpeaking(true);
        at += buffer.duration;
      }
      if (!at) throw new Error();
      setTimeout(() => { if (!stopped) { stop(); setSpeaking(false); next(); } }, (at - ctx.currentTime) * 1000 + 100);
    } catch {
      if (stopped || at) return;
      stop();
      const u = new SpeechSynthesisUtterance(text); // backup voice if Gemini is busy
      const voices = speechSynthesis.getVoices();
      u.voice = ["Google UK English Female", "Sonia", "Hazel", "Susan", "Heera", "Zira", "Female"]
        .map((name) => voices.find((v) => v.name.includes(name))).find(Boolean) || null;
      u.rate = 0.85; u.volume = 0.8; // calm and quiet
      u.onstart = () => setSpeaking(true);
      u.onend = () => { setSpeaking(false); next(); };
      speechSynthesis.speak(u);
    }
  }

  async function run(job) {
    setBusy(true); setError("");
    try { await job(); } catch (e) { setError(e.message); }
    setBusy(false);
  }

  const start = () => run(async () => {
    hush();
    const r = await api("session", { level });
    session.current = r.session_id; setSid(r.session_id); setComfort(r.comfort); setSafety(false); setReport(null);
    setMessages([{ who: "Margaret", text: r.reply }]);
    play(r.reply);
  });

  const send = (data) => run(async () => {
    // show typed or already-heard words at once, before Gemini answers
    const mine = { who: "You", text: data.text };
    if (data.text) setMessages((m) => [...m, mine]);
    let r;
    try { r = await api("turn", { session_id: sid, ...data }); }
    catch (e) { setMessages((m) => m.filter((x) => x !== mine)); throw e; }
    setMessages((m) => [...m.filter((x) => x !== mine), { who: "You", text: r.heard, approach: r.approach },
      { who: r.safety ? "Simulator" : "Margaret", text: r.reply }]);
    setComfort(r.comfort); setSafety(r.safety); setDraft("");
    play(r.reply, !r.safety);
  });

  async function toggleMic() {
    if (recording) return recorder.current.stop();
    hush(); setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = (recorder.current = new MediaRecorder(stream));
      rec.ondataavailable = (e) => chunks.push(e.data);
      let watch, spoke = false;
      if (hands.current) { // stop by itself after a pause
        const ctx = new AudioContext(), node = ctx.createAnalyser();
        ctx.createMediaStreamSource(stream).connect(node);
        const buf = new Float32Array(node.fftSize);
        let last = Date.now();
        watch = setInterval(() => {
          node.getFloatTimeDomainData(buf);
          if (Math.hypot(...buf) / Math.sqrt(buf.length) > 0.02) { spoke = true; last = Date.now(); }
          else if (Date.now() - last > (spoke ? 1100 : 15000)) rec.state === "recording" && rec.stop();
        }, 100);
        rec.addEventListener("stop", () => { clearInterval(watch); ctx.close(); });
      }
      // Chrome writes down the words while you talk, so only text has to be sent.
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      let words = "", done = Promise.resolve();
      if (Recognition) {
        const sr = new Recognition();
        sr.lang = "en-IN"; sr.continuous = true; sr.interimResults = true;
        sr.onresult = (e) => { words = [...e.results].map((r) => r[0].transcript).join(" "); };
        done = new Promise((ok) => { sr.onend = ok; });
        sr.start();
        rec.addEventListener("stop", () => sr.stop());
      }
      const auto = hands.current;
      rec.onstop = async () => {
        setRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        if (auto && !spoke) return;
        await Promise.race([done, new Promise((ok) => setTimeout(ok, 500))]);
        if (words.trim()) return send({ text: words.trim() });
        try { send({ audio: await toWav(new Blob(chunks)) }); }
        catch { setError("That recording could not be read. Please try again."); }
      };
      rec.start(); setRecording(true);
    } catch { setError("Allow microphone access, or type your message instead."); }
  }

  listen.current = () => recorder.current?.state !== "recording" && toggleMic();
  const finish = () => run(async () => { hush(); setReport(await api("feedback", { session_id: sid })); });
  const [label, colour] = mood(comfort);
  const closed = safety || report;
  const state = recording ? "Listening to you" : speaking ? "Margaret is speaking" : busy ? "Thinking" : sid ? "Waiting for you" : "In her room";
  const card = "rounded-3xl border border-white bg-white/80 shadow-lg shadow-cardigan/10 backdrop-blur";
  const primary = "rounded-full bg-cardigan px-6 py-3 font-bold text-white transition hover:brightness-110 disabled:opacity-50";

  return (
    <main className="mx-auto max-w-6xl p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl">Practise with Margaret</h1>
          <p className="mt-1 opacity-75">A calm space to practise care conversations.</p>
        </div>
        {status && (
          <p className={`flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold ${status.ok ? "text-sage" : "text-amber"}`}>
            <span className="h-2 w-2 rounded-full bg-current" />{status.detail}
          </p>
        )}
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[20rem_1fr]">
        <aside className={`${card} p-6 text-center`}>
          <div className="relative mx-auto h-32 w-32">
            {(speaking || recording) && (
              <span className={`absolute inset-0 rounded-full opacity-30 motion-safe:animate-ping ${recording ? "bg-amber" : "bg-cardigan"}`} />
            )}
            <div className="relative grid h-full w-full place-items-center rounded-full bg-gradient-to-br from-lilac to-sky font-serif text-5xl text-cardigan">M</div>
          </div>
          <h2 className="mt-3 font-serif text-2xl">Margaret, 82</h2>
          <p aria-live="polite" className="text-sm opacity-70">{state}</p>

          <div className="mt-5 text-left">
            <div className="flex justify-between text-sm font-bold"><span>How she feels</span><span>{sid ? label : "Not started"}</span></div>
            <div role="meter" aria-label="Margaret's comfort" aria-valuenow={comfort} aria-valuemin={0} aria-valuemax={100}
              className="mt-2 h-3 overflow-hidden rounded-full bg-mist">
              <div className={`h-full rounded-full transition-all duration-700 ${colour}`} style={{ width: (sid ? comfort : 0) + "%" }} />
            </div>
          </div>

          <div className="mt-5 flex rounded-full bg-mist p-1 text-sm">
            {["gentle", "standard", "hard"].map((l) => (
              <button key={l} onClick={() => setLevel(l)} aria-pressed={level === l}
                className={`flex-1 rounded-full py-1.5 capitalize ${level === l ? "bg-white font-bold shadow" : "opacity-70"}`}>{l}</button>
            ))}
          </div>
          <p className="mt-1 text-xs opacity-60">Level applies when a session starts.</p>
          <label className="mt-4 flex items-center justify-center gap-2 text-sm">
            <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} className="accent-cardigan" />
            Hands-free after her next reply
          </label>
          <p className="mt-5 rounded-2xl bg-sky/60 p-3 text-left text-sm">
            Ask before you act, offer a choice, and give her time to answer. She doesn’t want a shower today.
          </p>
        </aside>

        <section className={`${card} flex min-h-[70vh] flex-col p-4 sm:p-6`}>
          {!sid ? (
            <div className="m-auto max-w-sm text-center">
              <h2 className="font-serif text-2xl">Knock gently</h2>
              <p className="mt-2 opacity-75">Help Margaret feel safe, ask for her consent and protect her dignity.</p>
              <button onClick={start} disabled={busy} className={`mt-5 ${primary}`}>{busy ? "Knocking…" : "Start conversation"}</button>
            </div>
          ) : (
            <>
              <div aria-live="polite" className="h-[55vh] flex-1 space-y-4 overflow-y-auto pr-1">
                {messages.map((m, i) => (
                  <div key={i} className={m.who === "You" ? "text-right" : ""}>
                    <p className={`inline-block max-w-[85%] rounded-3xl px-5 py-3 text-left ${
                      m.who === "You" ? "rounded-br-md bg-cardigan text-white"
                        : m.who === "Simulator" ? "border-2 border-amber bg-white" : "rounded-bl-md bg-lilac"}`}>
                      <b className="block text-xs opacity-70">{m.who}</b>{m.text}
                    </p>
                    {m.approach && <div className="mt-1 text-xs opacity-60">Heard as {m.approach}</div>}
                  </div>
                ))}
                {busy && <p className="text-sm opacity-60 motion-safe:animate-pulse">One moment…</p>}
                <div ref={end} />
              </div>

              {!closed && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-mist pt-4">
                  <button onClick={toggleMic} disabled={busy} className={`${primary} ${recording ? "!bg-amber" : ""}`}>
                    {recording ? "Stop and send" : "Speak"}
                  </button>
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy || recording}
                    onKeyDown={(e) => e.key === "Enter" && draft.trim() && !busy && send({ text: draft })}
                    aria-label="Type your message" placeholder="Or type and press Enter"
                    className="min-w-40 flex-1 rounded-full border border-lilac bg-white px-5 py-3" />
                  <button onClick={finish} disabled={busy || recording || messages.length < 2}
                    className="rounded-full border border-cardigan px-5 py-3 font-bold text-cardigan disabled:opacity-40">Get feedback</button>
                </div>
              )}
              {safety && <p className="mt-4 font-bold">The role-play has stopped. Please talk to your trainer.</p>}
              {report && <Report report={report} turns={report.turns} history={report.history} />}
              {closed && <button onClick={start} disabled={busy} className={`mt-4 self-start ${primary}`}>Start again</button>}
            </>
          )}
          {error && <p role="alert" className="mt-3 font-bold text-amber">{error}</p>}
        </section>
      </div>

      {past.length > 0 && (
        <section className="mt-8">
          <h2 className="font-serif text-2xl">Past sessions</h2>
          {past.map((p) => (
            <details key={p.id} className={`${card} mt-3 p-4`}>
              <summary className="cursor-pointer">{new Date(p.created * 1000).toLocaleString()}, {p.level}{p.safety && ", stopped for safety"}</summary>
              {p.report && <Report {...p} />}
            </details>
          ))}
        </section>
      )}
    </main>
  );
}