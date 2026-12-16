import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { dayVisitorRowsFromCsv, passesFromCsv } from "../csv.js";
import { csvExample, uploadHint, useCategories, validity } from "../passCategories.js";
import { Card, Field, Loading, Page, Table, Tabs, confirmAction, useAction } from "../ui.jsx";

const BATCH = 100; // the backend takes up to 100 rows per request

// Upload a CSV of who gets one pass category (from the Pass categories page):
// MI number, name, photo link and optional details. Every valid row becomes a
// verified pass straight away.
export default function PassUpload() {
  const params = useParams();
  const categories = useCategories();
  const list = categories.data || [];
  const kind = list.find((c) => c.key === params.kind);
  if (categories.loading && !categories.data) return <Page title="Upload passes (CSV)"><Loading state={categories} /></Page>;
  if (!list.length) return <Page title="Upload passes (CSV)"><Card><p>No pass categories yet. <Link to="/passes/categories">Add one first.</Link></p></Card></Page>;
  if (!kind) return <Navigate to={`/passes/upload/${list[0].key}`} replace />;
  return <CategoryUpload key={kind.key} kind={kind} categories={list} onChanged={categories.reload} />;
}

function CategoryUpload({ kind, categories, onChanged }) {
  const navigate = useNavigate();
  const passType = kind.passType;
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  // "Import from day visitor": the sheet has only MI number / name / email;
  // photo and details come from the day visitor admin.
  const [fromDv, setFromDv] = useState(false);
  const [busy, run] = useAction();

  let preview = null;
  let previewError = "";
  if (text.trim()) {
    try {
      preview = fromDv ? dayVisitorRowsFromCsv(text) : passesFromCsv(text, passType, true);
    } catch (err) {
      previewError = err.message;
    }
  }

  const readFile = async (file) => {
    setError("");
    setResult(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError("Use a CSV under 5 MB.");
    setFileName(file.name);
    setText(await file.text());
  };

  const downloadExample = () => {
    const url = URL.createObjectURL(new Blob([csvExample() + "\n"], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${kind.key}-passes-example.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const upload = async () => {
    if (!preview?.length) return;
    setError("");
    setResult(null);
    const total = { issued: 0, updated: 0, linked: 0, notLinked: 0, errors: [] };
    const done = await run(async () => {
      for (let i = 0; i < preview.length; i += BATCH) {
        const batch = preview.slice(i, i + BATCH);
        setProgress(`Uploading ${Math.min(i + BATCH, preview.length)} of ${preview.length}…`);
        const res = await api.post("festival-admin/passes/upload", { kind: kind.key, students: batch.map((r) => r.data), ...(fromDv ? { fromDayVisitor: true } : {}) });
        const d = res.data;
        total.issued += d.issued;
        total.updated += d.updated;
        total.linked += d.linked;
        total.notLinked += d.notLinked;
        for (const e of d.errors) total.errors.push({ line: batch[e.index]?.line, message: e.message, mi: batch[e.index]?.data.mi_no || batch[e.index]?.data.email });
      }
      return total;
    }, (t) => `${t.issued + t.updated} pass(es) uploaded${t.errors.length ? `, ${t.errors.length} row(s) skipped` : ""}`);
    setProgress(null);
    if (done) { setResult(done); onChanged(); }
  };

  const clear = async () => {
    if (!confirmAction(`Delete every pass uploaded for "${kind.name}"?\n\n${kind.uploaded} uploaded row(s) and ${kind.issued} pass(es) in attendees' apps will be removed. This cannot be undone.`)) return;
    const ok = await run(() => api.del(`festival-admin/passes/categories/${kind.key}/passes`), (r) => r?.message || "Passes deleted");
    if (ok) { setResult(null); onChanged(); }
  };

  return (
    <Page
      title="Upload passes (CSV)"
      subtitle="Each pass category has its own sheet. Upload who gets it and the pass appears in their app during the category's validity window, on its background."
    >
      <Tabs tabs={categories.map((c) => ({ value: c.key, label: c.name, count: c.uploaded }))} value={kind.key} onChange={(k) => navigate(`/passes/upload/${k}`)} />
      <Card title={`${kind.name}: what is uploaded now`} actions={<button className="btn btn-small btn-danger" disabled={busy || !(kind.uploaded + kind.issued)} onClick={clear}>Delete this CSV's passes</button>}>
        <p className="muted">{kind.uploaded} row(s) uploaded, {kind.issued} pass(es) in attendees' apps. Valid: {validity(kind)} (change it on <Link to="/passes/categories">Pass categories</Link>). Uploading again adds new people and updates existing ones; delete first to replace the whole sheet.</p>
      </Card>
      <Card title={`1. Choose the CSV for ${kind.name} passes`} actions={!fromDv && <button className="btn btn-small" onClick={downloadExample}>Download example</button>}>
        <Tabs
          tabs={[{ value: "csv", label: "CSV with photo links" }, { value: "dv", label: "Import from day visitor" }]}
          value={fromDv ? "dv" : "csv"}
          onChange={(v) => { setFromDv(v === "dv"); setResult(null); }}
        />
        {fromDv
          ? <p className="muted">Columns: MI number, name, email (only these are needed). Each person's photo, college and gender are taken from their day visitor registration; a row is matched by MI number, or by email if the MI number isn't found. Everyone in this sheet gets a "{kind.name}" pass labelled "{kind.label}". People not on the day visitor site, or with no photo there, are listed as skipped.</p>
          : <p className="muted">{uploadHint(kind)} Photo links must start with https:// (a Cloudinary link works). Uploading the same MI number again updates that pass.</p>}
        <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} />
        <Field label="Or paste CSV">
          <textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setFileName(""); setResult(null); }} placeholder={fromDv ? "mi_no,name,email\nMI-KOV-0002,Asha Rao,asha@example.com" : csvExample()} />
        </Field>
        {(error || previewError) && <div className="notice notice-error">{error || previewError}</div>}
      </Card>

      {preview && (
        <Card
          title={`2. Check and upload: ${preview.length} row(s)${fileName ? ` from ${fileName}` : ""}`}
          actions={<button className="btn btn-primary" disabled={busy || !preview.length} onClick={upload}>Upload {preview.length} pass(es)</button>}
        >
          {progress && <div className="notice notice-info">{progress}</div>}
          <Table
            rowKey={(r) => r.line}
            rows={preview.slice(0, 8)}
            columns={fromDv ? [
              { label: "Line", render: (r) => r.line, width: 60 },
              { label: "MI no.", render: (r) => r.data.mi_no || "—" },
              { label: "Name", render: (r) => r.data.full_name || "—" },
              { label: "Email", render: (r) => r.data.email || "—" },
              { label: "Photo", render: () => <span className="muted small">from day visitor</span> },
            ] : [
              { label: "Line", render: (r) => r.line, width: 60 },
              { label: "Photo", render: (r) => (r.data.photo_url?.startsWith("https://")
                ? <img src={r.data.photo_url} alt="" width="36" height="36" style={{ borderRadius: 6, objectFit: "cover" }} />
                : <span className="muted small">no https link</span>) },
              { label: "MI no.", render: (r) => r.data.mi_no || "—" },
              { label: "Name", render: (r) => r.data.full_name || "—" },
              { label: "Phone", render: (r) => r.data.phone || "—" },
              { label: "College", render: (r) => r.data.college || "—" },
            ]}
          />
          {preview.length > 8 && <div className="muted small">…and {preview.length - 8} more.</div>}
        </Card>
      )}

      {result && (
        <Card title="Result">
          <p>
            <strong>{result.issued}</strong> new pass(es), <strong>{result.updated}</strong> updated.{" "}
            {result.linked} matched an app account and show in the app now.
            {result.notLinked > 0 && ` ${result.notLinked} MI number(s) have no app account yet; their pass appears as soon as they sign up with that MI number.`}
          </p>
          {result.errors.length > 0 && (
            <>
              <div className="notice notice-error">{result.errors.length} row(s) were skipped. Fix them in the sheet and upload again; rows already uploaded won't duplicate.</div>
              <Table
                rowKey={(e) => `${e.line}-${e.message}`}
                rows={result.errors}
                columns={[
                  { label: "Line", render: (e) => e.line ?? "—", width: 60 },
                  { label: "MI no.", render: (e) => e.mi || "—" },
                  { label: "Problem", render: (e) => e.message },
                ]}
              />
            </>
          )}
        </Card>
      )}
    </Page>
  );
}
