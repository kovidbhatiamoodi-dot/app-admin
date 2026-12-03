import { useState } from "react";
import { api } from "../api.js";
import { Card, Field, Loading, Page, useAction, useLoad } from "../ui.jsx";

const DEFAULT_DAYS = [
  { label: "Day 0", date: "2026-12-20" },
  { label: "Day 1", date: "2026-12-21" },
  { label: "Day 2", date: "2026-12-22" },
  { label: "Day 3", date: "2026-12-23" },
  { label: "Day 4", date: "2026-12-24" },
];

const lines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);

// Festival day dates (the app groups events under them), the guidelines shown
// on every ticket, and the guidelines shown in the Planner. All of it reaches
// the installed app without a release.
export default function FestivalContent() {
  const config = useLoad(() => api.get("app-config/admin"));
  const [draft, setDraft] = useState(null);
  const [busy, run] = useAction();
  const saved = config.data?.config?.festival || {};
  const current = draft || {
    days: saved.days?.length ? saved.days : DEFAULT_DAYS,
    ticketGuidelines: saved.ticketGuidelines || "",
    plannerGuidelines: saved.plannerGuidelines || "",
    eventsGuidelines: saved.eventsGuidelines || "",
    guideSections: saved.guideSections || [],
  };
  const update = (patch) => setDraft({ ...current, ...patch });
  const setDay = (i, key, value) => update({ days: current.days.map((d, n) => (n === i ? { ...d, [key]: value } : d)) });

  const addDay = () => {
    const last = current.days[current.days.length - 1];
    const next = last?.date ? new Date(`${last.date}T00:00:00Z`) : new Date();
    next.setUTCDate(next.getUTCDate() + 1);
    update({ days: [...current.days, { label: `Day ${current.days.length}`, date: next.toISOString().slice(0, 10) }] });
  };

  const save = async () => {
    const value = {
      ...saved,
      days: current.days.map((d) => ({ label: d.label.trim(), date: d.date })),
      ticketGuidelines: current.ticketGuidelines.trim(),
      plannerGuidelines: current.plannerGuidelines.trim(),
      eventsGuidelines: current.eventsGuidelines.trim(),
      guideSections: current.guideSections
        .map((s) => ({ title: s.title.trim(), body: s.body.trim() }))
        .filter((s) => s.title || s.body),
    };
    const ok = await run(() => api.put("app-config/festival", { value }), "Saved, live in the app now");
    if (ok) {
      setDraft(null);
      config.reload();
    }
  };

  const setSection = (i, key, value) => update({ guideSections: current.guideSections.map((s, n) => (n === i ? { ...s, [key]: value } : s)) });
  const moveSection = (i, by) => {
    const list = [...current.guideSections];
    const [item] = list.splice(i, 1);
    list.splice(i + by, 0, item);
    update({ guideSections: list });
  };

  const fmt = (date) => {
    const d = new Date(`${date}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  };

  return (
    <Page
      title="Festival days & guidelines"
      subtitle="Festival days, the Guidelines page, and the guidelines shown on tickets and at the top of the Planner and Events tabs. Changes need no app release."
      actions={(
        <div className="row">
          {draft && <button className="btn" disabled={busy} onClick={() => setDraft(null)}>Discard</button>}
          <button className="btn btn-primary" disabled={busy || !draft} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        </div>
      )}
    >
      <Loading state={config}>
        <Card title="Festival days" actions={<button className="btn btn-small" onClick={addDay} disabled={current.days.length >= 14}>Add day</button>}>
          <p className="muted">Events are listed under the day they start on (IST). Events on other dates still show in the app, under their own date.</p>
          <div className="stack">
            {current.days.map((day, i) => (
              <div className="row" key={i} style={{ flexWrap: "nowrap" }}>
                <input value={day.label} onChange={(e) => setDay(i, "label", e.target.value)} maxLength={30} style={{ maxWidth: 160 }} aria-label={`Day ${i + 1} name`} />
                <input type="date" value={day.date} onChange={(e) => setDay(i, "date", e.target.value)} style={{ maxWidth: 200 }} aria-label={`${day.label} date`} />
                <span className="muted small" style={{ minWidth: 110 }}>{fmt(day.date)}</span>
                <button className="btn btn-small btn-danger" disabled={current.days.length <= 1} onClick={() => update({ days: current.days.filter((_, n) => n !== i) })}>Remove</button>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Common ticket guidelines">
          <Field label="Shown on every booked ticket" full hint={`One guideline per line. Shown before each event's own guidelines. ${lines(current.ticketGuidelines).length} line(s).`}>
            <textarea rows={6} maxLength={4000} value={current.ticketGuidelines} onChange={(e) => update({ ticketGuidelines: e.target.value })} placeholder={"Carry a photo ID\nThe QR is valid for one entry"} />
          </Field>
        </Card>

        <Card title="Planner guidelines">
          <Field label="Shown at the top of the Planner" full hint={`One guideline per line. ${lines(current.plannerGuidelines).length} line(s).`}>
            <textarea rows={6} maxLength={4000} value={current.plannerGuidelines} onChange={(e) => update({ plannerGuidelines: e.target.value })} placeholder={"Book events from the Events tab\nBooked events appear here by day"} />
          </Field>
        </Card>
        <Card title="Events tab guidelines">
          <Field label="Shown at the top of the Events tab" full hint={`One guideline per line. ${lines(current.eventsGuidelines).length} line(s).`}>
            <textarea rows={5} maxLength={4000} value={current.eventsGuidelines} onChange={(e) => update({ eventsGuidelines: e.target.value })} placeholder={["Book from the event page when you are near the venue", "Add events to your planner without booking"].join("\n")} />
          </Field>
        </Card>

        <Card
          title="Guidelines page"
          actions={<button className="btn btn-small" disabled={current.guideSections.length >= 30} onClick={() => update({ guideSections: [...current.guideSections, { title: "", body: "" }] })}>Add section</button>}
        >
          <p className="muted">A full page in the app (opened from Home) with every guideline attendees need, in titled sections. One guideline per line.</p>
          {current.guideSections.length === 0 && <div className="notice notice-info">No sections yet. The app hides the Guidelines link until there is one.</div>}
          <div className="stack">
            {current.guideSections.map((section, i) => (
              <div key={i} className="stack" style={{ border: "1px solid var(--border, #333)", borderRadius: 10, padding: 12 }}>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <input value={section.title} maxLength={80} placeholder="Section title, e.g. Entry and security" onChange={(e) => setSection(i, "title", e.target.value)} aria-label={`Section ${i + 1} title`} />
                  <button className="btn btn-small" disabled={i === 0} onClick={() => moveSection(i, -1)} aria-label="Move up">↑</button>
                  <button className="btn btn-small" disabled={i === current.guideSections.length - 1} onClick={() => moveSection(i, 1)} aria-label="Move down">↓</button>
                  <button className="btn btn-small btn-danger" onClick={() => update({ guideSections: current.guideSections.filter((_, n) => n !== i) })}>Remove</button>
                </div>
                <textarea rows={4} maxLength={6000} value={section.body} placeholder={["Carry a photo ID", "Entry closes at 10 PM"].join("\n")} onChange={(e) => setSection(i, "body", e.target.value)} aria-label={`Section ${i + 1} guidelines`} />
              </div>
            ))}
          </div>
        </Card>
      </Loading>
    </Page>
  );
}
