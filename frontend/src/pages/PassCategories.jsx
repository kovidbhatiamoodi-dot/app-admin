import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { Badge, Card, Field, Loading, Modal, Page, Table, confirmAction, useAction } from "../ui.jsx";
import { TYPE_LABELS, WINDOW_LABELS, WINDOW_TONES, fromIstInput, toIstInput, useCategories, validity } from "../passCategories.js";

const EMPTY = { name: "", passType: "day", label: "", validFrom: "", validUntil: "", hideForAccommodation: false };
const slug = (name) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

// Validity window inputs, in IST.
function WindowFields({ value, onChange }) {
  return (
    <>
      <Field label="Valid from (IST)" hint="Leave empty to show the pass as soon as it is issued.">
        <input type="datetime-local" value={value.validFrom} onChange={(e) => onChange({ ...value, validFrom: e.target.value })} />
      </Field>
      <Field label="Valid until (IST)" hint="At this moment the pass disappears from the app. Leave empty for no end.">
        <input type="datetime-local" value={value.validUntil} onChange={(e) => onChange({ ...value, validUntil: e.target.value })} />
      </Field>
    </>
  );
}

// Only entry passes can be hidden from accommodation holders.
function AccoRule({ value, onChange }) {
  return (
    <label className="row field-full">
      <input type="checkbox" checked={!!value.hideForAccommodation} onChange={(e) => onChange({ ...value, hideForAccommodation: e.target.checked })} />
      Hide this pass from people who also hold an accommodation pass (their accommodation pass already admits them every day). Leave off for passes like Influencer that should always show.
    </label>
  );
}

function EditCategory({ category, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: category.name, order: category.order, hideForAccommodation: category.hideForAccommodation,
    validFrom: toIstInput(category.validFrom), validUntil: toIstInput(category.validUntil),
  });
  const [busy, run] = useAction();
  const save = async () => {
    const ok = await run(() => api.patch(`festival-admin/passes/categories/${category.key}`, {
      name: form.name, order: Number(form.order), hideForAccommodation: form.hideForAccommodation,
      validFrom: fromIstInput(form.validFrom), validUntil: fromIstInput(form.validUntil),
    }), `${form.name}: saved, live in the app now`);
    if (ok) onSaved();
  };
  return (
    <Modal title={`Edit ${category.name}`} onClose={onClose}>
      <div className="form-grid">
        <Field label="Name"><input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Order" hint="Lower comes first in the app and in these lists."><input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} /></Field>
        <WindowFields value={form} onChange={setForm} />
        {category.passType === "day" && <AccoRule value={form} onChange={setForm} />}
        <div className="field-full muted small">Key <code>{category.key}</code>, type and pass label “{category.label}” stay fixed: issued passes are filed under them.</div>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn btn-primary" disabled={busy || !form.name.trim()} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

export default function PassCategories() {
  const list = useCategories();
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [busy, run] = useAction();
  const categories = list.data || [];

  const add = async () => {
    const ok = await run(() => api.post("festival-admin/passes/categories", {
      name: form.name.trim(), passType: form.passType, label: form.label.trim(), hideForAccommodation: form.hideForAccommodation,
      validFrom: fromIstInput(form.validFrom), validUntil: fromIstInput(form.validUntil),
    }), `${form.name.trim()} added. Upload its background and CSV next.`);
    if (ok) { setForm(EMPTY); list.reload(); }
  };

  const clear = async (c) => {
    const total = c.uploaded + c.issued;
    if (!total) return;
    if (!confirmAction(`Delete every pass uploaded for "${c.name}"?\n\n${c.uploaded} uploaded row(s) and ${c.issued} pass(es) in attendees' apps will be removed. This cannot be undone. You can upload a fresh CSV afterwards.`)) return;
    await run(() => api.del(`festival-admin/passes/categories/${c.key}/passes`), (r) => r?.message || "Passes deleted");
    list.reload();
  };

  const remove = async (c) => {
    const withPasses = c.uploaded + c.issued > 0;
    const text = withPasses
      ? `Delete the category "${c.name}" AND its ${c.uploaded} uploaded row(s) and ${c.issued} pass(es)?\n\nThe passes vanish from attendees' apps, and its background and design are deleted. This cannot be undone.`
      : `Delete the category "${c.name}"? Its background and design are deleted too.`;
    if (!confirmAction(text)) return;
    if (withPasses && window.prompt(`Type the category name to confirm: ${c.name}`)?.trim() !== c.name) return;
    await run(() => api.del(`festival-admin/passes/categories/${c.key}`, withPasses ? { purge: 1 } : undefined), `${c.name} deleted`);
    list.reload();
  };

  const key = slug(form.name);
  return (
    <Page
      title="Pass categories"
      subtitle="Every kind of pass (Day 1, Day 3, Accommodation, …) is a category. Each one has its own validity window, background, design and CSV of pass holders. Changes reach the app straight away; a revoked pass disappears from the app."
    >
      <Card title="Categories">
        <Loading state={list}>
          <Table
            rowKey={(c) => c.key}
            rows={categories}
            empty="No categories yet. Add one below."
            columns={[
              { label: "Category", render: (c) => (<div><strong>{c.name}</strong><div className="muted small"><code>{c.key}</code> · {TYPE_LABELS[c.passType]} · label “{c.label}”{c.hideForAccommodation ? " · hidden for accommodation holders" : ""}</div></div>) },
              { label: "Valid", render: (c) => (<div><Badge value={WINDOW_LABELS[c.window]} tone={WINDOW_TONES[c.window]} /><div className="muted small">{validity(c)}</div></div>) },
              { label: "Passes", render: (c) => (<div>{c.issued} in apps<div className="muted small">{c.uploaded} uploaded{c.revoked ? ` · ${c.revoked} revoked` : ""}</div></div>) },
              { label: "Background", render: (c) => (c.hasArtwork ? <Badge value="set" tone="good" /> : <Badge value="missing" tone="warn" />) },
              { label: "", render: (c) => (
                <div className="row">
                  <button className="btn btn-small" onClick={() => setEditing(c)}>Edit</button>
                  <Link className="btn btn-small" to={`/passes/design/${c.key}`}>Design</Link>
                  <Link className="btn btn-small" to={`/passes/upload/${c.key}`}>CSV</Link>
                  <Link className="btn btn-small" to={`/passes/issued/${c.key}`}>Issued</Link>
                  <button className="btn btn-small btn-danger" disabled={busy || !(c.uploaded + c.issued)} onClick={() => clear(c)}>Clear CSV</button>
                  <button className="btn btn-small btn-danger" disabled={busy} onClick={() => remove(c)}>Delete</button>
                </div>
              ) },
            ]}
          />
        </Loading>
      </Card>

      <Card title="Add a category" actions={<button className="btn btn-primary" disabled={busy || !key} onClick={add}>Add category</button>}>
        <div className="form-grid">
          <Field label="Name" hint={key ? <>Key: <code>{key}</code> (fixed once added)</> : "e.g. Day 3, Pro night, External accommodation"}>
            <input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Type" hint="Accommodation passes show as stay passes and unlock the attendee's room details.">
            <select value={form.passType} onChange={(e) => setForm({ ...form, passType: e.target.value })}>
              <option value="day">{TYPE_LABELS.day}</option>
              <option value="accommodation">{TYPE_LABELS.accommodation}</option>
            </select>
          </Field>
          <Field label="Label on the pass and in its QR" hint={`Empty = the name. One pass per person per label: categories with the same label (like "All days") share one pass, and uploading someone to the other one moves them.`}>
            <input value={form.label} maxLength={60} placeholder={form.name || "Day 3"} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          </Field>
          <div />
          <WindowFields value={form} onChange={setForm} />
          {form.passType === "day" && <AccoRule value={form} onChange={setForm} />}
        </div>
      </Card>

      {editing && <EditCategory category={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
    </Page>
  );
}
