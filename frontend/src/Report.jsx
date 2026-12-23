const skills = ["communication", "consent", "dignity"];
const colour = { respectful: "bg-sage", neutral: "bg-cardigan", forceful: "bg-amber" };

export default function Report({ report, turns, history }) {
  function download() {
    const text = [...skills.map((k) => `${k}: ${report[k].score}/5. ${report[k].comment}`),
      "Next step: " + report.next_step, "", ...history.map(([who, t]) => `${who}: ${t}`)].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "margaret-feedback.txt";
    a.click();
  }
  return (
    <section className="mt-4 rounded-2xl bg-white p-5">
      <h2 className="font-serif text-2xl">Your feedback</h2>
      {skills.map((k) => (
        <div key={k} className="mt-3">
          <h3 className="font-bold capitalize">{k}: {report[k].score} out of 5</h3>
          <p>{report[k].comment}</p>
        </div>
      ))}
      <p className="mt-4"><b>Try next time:</b> {report.next_step}</p>
      {turns.length > 0 && (
        <>
          <h3 className="mt-4 font-bold">Her comfort after each thing you said</h3>
          <div className="mt-2 flex h-24 items-end gap-1">
            {turns.map((t, i) => (
              <div key={i} title={`${t.approach}: ${t.comfort}`} className={`max-w-8 flex-1 rounded-t ${colour[t.approach]}`}
                style={{ height: Math.max(t.comfort, 4) + "%" }} />
            ))}
          </div>
          <p className="text-sm opacity-70">Green: respectful. Purple: neutral. Amber: forceful.</p>
        </>
      )}
      <button onClick={download} className="mt-4 rounded-full border-2 border-ink px-5 py-2 font-bold">Download report</button>
      <p className="mt-3 text-sm opacity-70">Estimated session cost: ${report.cost_usd}</p>
    </section>
  );
}
