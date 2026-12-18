import { useMemo, useState } from "react";
import { api } from "../api.js";
import LABELS from "../data/map-labels.json";
import { Card, Loading, Page, useAction, useLoad } from "../ui.jsx";

// Building and venue names printed on the app's campus map (SAC, Hostel 15A,
// LT…). They come from the map bundled in the app; this page only picks
// which of them are shown. Saved as the `mapLabels` app-config group
// ({ hidden: [names] }), so changes reach the app without a release.
//
// data/map-labels.json is generated from the app's
// assets/campus_map/style.json (buildings, building-pins and sports names;
// food stalls are left out — they have their own "Food stalls" chip).
const GROUPS = [...new Set(LABELS.map((l) => l.group))];

export default function MapLabels() {
  const config = useLoad(() => api.get("app-config/admin"));
  const [draft, setDraft] = useState(null); // Set of hidden names
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState("all"); // all | shown | hidden
  const [busy, run] = useAction();

  const saved = useMemo(
    () => new Set(config.data?.config?.mapLabels?.hidden || []),
    [config.data],
  );
  const hidden = draft || saved;

  const q = query.trim().toLowerCase();
  const visible = LABELS.filter(
    (l) =>
      (!q || l.name.toLowerCase().includes(q)) &&
      (only === "all" || (only === "hidden") === hidden.has(l.name)),
  );

  const setHidden = (names, hide) => {
    const next = new Set(hidden);
    for (const name of names) {
      if (hide) next.add(name);
      else next.delete(name);
    }
    setDraft(next);
  };

  const save = async () => {
    // Keep names the admin hid earlier even if a newer list no longer has
    // them; drop nothing silently.
    const value = { hidden: [...hidden].sort((a, b) => a.localeCompare(b)) };
    const ok = await run(() => api.put("app-config/mapLabels", { value }), "Saved, live in the app now");
    if (ok) {
      setDraft(null);
      config.reload();
    }
  };

  const shownCount = LABELS.filter((l) => !hidden.has(l.name)).length;

  return (
    <Page
      title="Map labels"
      subtitle="Which building and venue names are printed on the app's map. Ticked = shown. Event pins, Places, Map groups and Food stalls are not affected."
      actions={(
        <div className="row">
          {draft && <button className="btn" disabled={busy} onClick={() => setDraft(null)}>Discard</button>}
          <button className="btn btn-primary" disabled={busy || !draft} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        </div>
      )}
    >
      <Loading state={config}>
        <Card>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <input
              type="search"
              placeholder="Search a building, e.g. Hostel 15"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ flex: "1 1 240px" }}
            />
            <select value={only} onChange={(e) => setOnly(e.target.value)} style={{ width: "auto" }}>
              <option value="all">All labels</option>
              <option value="shown">Only shown</option>
              <option value="hidden">Only hidden</option>
            </select>
            <span className="muted small">{shownCount} of {LABELS.length} shown</span>
          </div>
          <div className="row" style={{ flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <button className="btn btn-small" onClick={() => setHidden(visible.map((l) => l.name), false)}>
              Show {q || only !== "all" ? "these" : "all"} ({visible.length})
            </button>
            <button className="btn btn-small" onClick={() => setHidden(visible.map((l) => l.name), true)}>
              Hide {q || only !== "all" ? "these" : "all"} ({visible.length})
            </button>
          </div>
        </Card>

        {GROUPS.map((group) => {
          const rows = visible.filter((l) => l.group === group);
          if (!rows.length) return null;
          const groupShown = rows.filter((l) => !hidden.has(l.name)).length;
          return (
            <Card
              key={group}
              title={`${group} · ${groupShown}/${rows.length} shown`}
              actions={(
                <>
                  <button className="btn btn-small" onClick={() => setHidden(rows.map((l) => l.name), false)}>Show all</button>
                  <button className="btn btn-small" onClick={() => setHidden(rows.map((l) => l.name), true)}>Hide all</button>
                </>
              )}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "4px 16px" }}>
                {rows.map((l) => (
                  <label key={l.name} className="row" style={{ flexWrap: "nowrap", gap: 8, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={!hidden.has(l.name)}
                      onChange={(e) => setHidden([l.name], !e.target.checked)}
                    />
                    <span className={hidden.has(l.name) ? "muted" : ""}>{l.name}</span>
                  </label>
                ))}
              </div>
            </Card>
          );
        })}
        {visible.length === 0 && <div className="notice notice-info">No label matches “{query}”.</div>}
      </Loading>
    </Page>
  );
}
