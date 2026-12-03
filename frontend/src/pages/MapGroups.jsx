import { useState } from "react";
import { api } from "../api.js";
import MapLocationFields from "../MapLocationFields.jsx";
import { Card, Field, Loading, Modal, Page, Table, confirmAction, useAction, useLoad } from "../ui.jsx";

const COLORS = ["#22C55E", "#38BDF8", "#F59E0B", "#EF4444", "#A855F7", "#EC4899"];

// Groups of named spots (water points, help desks, parking…). The app pins
// each group on the map with its own on/off chip, and finds every spot in map
// search. Saved as the `map` app-config group, so no app release is needed.
export default function MapGroups() {
  const config = useLoad(() => api.get("app-config/admin"));
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null); // { group, index } index -1 = new spot
  const [busy, run] = useAction();
  const groups = draft || config.data?.config?.map?.groups || [];
  const update = (next) => setDraft(next);
  const setGroup = (i, patch) => update(groups.map((g, n) => (n === i ? { ...g, ...patch } : g)));

  const addGroup = () => update([...groups, { name: "", color: COLORS[groups.length % COLORS.length], spots: [] }]);
  const removeGroup = async (i) => {
    const group = groups[i];
    if (group.spots.length && !(await confirmAction(`Remove ${group.name || "this group"} and its ${group.spots.length} spot(s)? Save to apply.`))) return;
    update(groups.filter((_, n) => n !== i));
  };

  const saveSpot = (spot) => {
    const { group, index } = editing;
    const spots = groups[group].spots;
    setGroup(group, { spots: index < 0 ? [...spots, spot] : spots.map((s, n) => (n === index ? spot : s)) });
    setEditing(null);
  };

  const save = async () => {
    const value = {
      groups: groups.map((g) => ({
        name: g.name.trim(),
        color: g.color || "",
        spots: g.spots.map((s) => ({ name: s.name.trim(), lat: Number(s.lat), lng: Number(s.lng) })),
      })),
    };
    const ok = await run(() => api.put("app-config/map", { value }), "Saved, live in the app now");
    if (ok) {
      setDraft(null);
      config.reload();
    }
  };

  return (
    <Page
      title="Map groups"
      subtitle="Your own map layers: a group (e.g. Water points, Help desks, Parking) with named spots. The app pins them with an on/off chip per group and finds every spot in map search."
      actions={(
        <div className="row">
          {draft && <button className="btn" disabled={busy} onClick={() => setDraft(null)}>Discard</button>}
          <button className="btn" onClick={addGroup} disabled={groups.length >= 20}>Add group</button>
          <button className="btn btn-primary" disabled={busy || !draft} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        </div>
      )}
    >
      <Loading state={config}>
        {groups.length === 0 && <div className="notice notice-info">No groups yet. Add a group, then add its spots.</div>}
        {groups.map((group, i) => (
          <Card
            key={i}
            title={group.name || `Group ${i + 1}`}
            actions={(
              <>
                <button className="btn btn-small" disabled={group.spots.length >= 300} onClick={() => setEditing({ group: i, index: -1 })}>Add spot</button>
                <button className="btn btn-small btn-danger" onClick={() => removeGroup(i)}>Remove group</button>
              </>
            )}
          >
            <div className="form-grid">
              <Field label="Group name" hint="Shown on the map chip, e.g. Water points">
                <input value={group.name} maxLength={40} onChange={(e) => setGroup(i, { name: e.target.value })} placeholder="Water points" />
              </Field>
              <Field label="Pin colour">
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <input type="color" value={group.color || "#22C55E"} onChange={(e) => setGroup(i, { color: e.target.value.toUpperCase() })} style={{ width: 56, padding: 2 }} />
                  <span className="muted small">{group.color || "#22C55E"}</span>
                </div>
              </Field>
            </div>
            <Table
              rowKey={(row) => `${row.i}`}
              rows={group.spots.map((spot, n) => ({ ...spot, i: n }))}
              empty="No spots yet. Add one with Add spot."
              columns={[
                { label: "Spot", key: "name" },
                { label: "Coordinates", render: (s) => <span className="muted small">{Number(s.lat).toFixed(5)}, {Number(s.lng).toFixed(5)}</span> },
                {
                  label: "",
                  width: 150,
                  render: (s) => (
                    <div className="row">
                      <button className="btn btn-small" onClick={() => setEditing({ group: i, index: s.i })}>Edit</button>
                      <button className="btn btn-small btn-danger" onClick={() => setGroup(i, { spots: group.spots.filter((_, n) => n !== s.i) })}>Remove</button>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        ))}
        {editing && (
          <SpotForm
            groupName={groups[editing.group]?.name || "this group"}
            spot={editing.index >= 0 ? groups[editing.group].spots[editing.index] : null}
            onClose={() => setEditing(null)}
            onSave={saveSpot}
          />
        )}
      </Loading>
    </Page>
  );
}

function SpotForm({ groupName, spot, onClose, onSave }) {
  const [f, setF] = useState({
    name: spot?.name || "",
    lat: spot ? String(spot.lat) : "",
    lng: spot ? String(spot.lng) : "",
  });
  const [error, setError] = useState("");
  const submit = (e) => {
    e.preventDefault();
    const lat = Number(f.lat);
    const lng = Number(f.lng);
    if (!f.name.trim()) return setError("Give the spot a name.");
    if (f.lat === "" || f.lng === "" || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return setError("Pick a place or enter a real latitude and longitude.");
    }
    onSave({ name: f.name.trim(), lat, lng });
  };
  return (
    <Modal title={spot ? `Edit ${spot.name}` : `Add a spot to ${groupName}`} onClose={onClose} wide>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Spot name" full hint="What people search for and see on the pin, e.g. Water point near SAC">
          <input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </Field>
        <MapLocationFields value={f} setValue={setF} />
        {error && <div className="notice notice-error field-full">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{spot ? "Update spot" : "Add spot"}</button>
        </div>
      </form>
    </Modal>
  );
}
