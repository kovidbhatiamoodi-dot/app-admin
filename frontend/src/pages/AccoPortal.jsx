import { useState } from "react";
import { api, appApiUrl } from "../api.js";
import { accoInviteesFromCsv } from "../csv.js";
import { Badge, Card, Field, Loading, Modal, Page, Pager, Table, Tabs, confirmAction, fmtDate, useAction, useLoad, useToast } from "../ui.jsx";

const BATCH = 100; // the backend takes up to 100 rows per request
const PORTAL_URL = "https://accomodationverificaion.moodi.org/";
const BASE = "festival-admin/passes/acco-portal";
const EXAMPLE = "email,mi_no,full_name,gender,phone,college\nasha@example.com,MI-ASH-1234,Asha Rao,Female,9876543210,IIT Delhi";

// Internal accommodation portal: upload who may sign in (CSV of emails), watch
// how many have submitted their photo + college ID, and check submissions.
// A pass is issued (and shows in the app) the moment someone submits.
export default function AccoPortal() {
  const stats = useLoad(() => api.get(`${BASE}/stats`), []);
  const [listVersion, setListVersion] = useState(0);
  const refresh = () => { stats.reload(); setListVersion((v) => v + 1); };
  const s = stats.data;

  return (
    <Page
      title="Internal acco portal"
      subtitle="People on this list sign in with their email, submit a photo and college ID card, and get their internal accommodation pass in the app straight away."
      actions={<button className="btn" onClick={refresh}>Refresh</button>}
    >
      <PortalLink />
      <Loading state={stats}>
        {s && (
          <>
            {!s.storageReady && <div className="notice notice-error">Cloudflare R2 is not set up on the server (R2_* in .env), so submissions will fail.</div>}
            <div className="grid-stats">
              <Stat label="On the list" value={s.total} />
              <Stat label="Submitted" value={s.submitted} hint={pct(s.submitted, s.total)} />
              <Stat label="Not submitted yet" value={s.pending} hint={pct(s.pending, s.total)} />
              <Stat label="Passes made" value={s.passIssued} />
              <Stat label="Pass in app" value={s.inApp} hint="linked to an app account" />
              <Stat label="Waiting for app signup" value={s.waitingForAppAccount} hint="submitted, no app account with that email yet" />
            </div>
          </>
        )}
      </Loading>
      <UploadList onDone={refresh} />
      <People version={listVersion} onChanged={refresh} />
    </Page>
  );
}

const pct = (n, total) => (total ? `${Math.round((n / total) * 100)}%` : "");

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <span className="muted small">{label}</span>
      <strong>{value ?? "—"}</strong>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

function PortalLink() {
  const toast = useToast();
  const copy = async () => {
    try { await navigator.clipboard.writeText(PORTAL_URL); toast.success("Portal link copied"); } catch { toast.error(new Error("Copy failed")); }
  };
  return (
    <Card title="Portal link (share with internal acco people)" actions={<button className="btn btn-small" onClick={copy}>Copy link</button>}>
      <p><a href={PORTAL_URL} target="_blank" rel="noreferrer">{PORTAL_URL}</a></p>
      <p className="muted small">Only emails uploaded below can sign in (a 6-digit code is emailed to them). Each person submits once; use “Let them resubmit” to undo a wrong submission.</p>
    </Card>
  );
}

function UploadList({ onDone }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, run] = useAction();

  let preview = null;
  let previewError = "";
  if (text.trim()) {
    try { preview = accoInviteesFromCsv(text); } catch (err) { previewError = err.message; }
  }

  const readFile = async (file) => {
    setError(""); setResult(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError("Use a CSV under 5 MB.");
    setFileName(file.name);
    setText(await file.text());
  };

  const upload = async () => {
    if (!preview?.length) return;
    setResult(null);
    const total = { added: 0, updated: 0, errors: [] };
    const done = await run(async () => {
      for (let i = 0; i < preview.length; i += BATCH) {
        const batch = preview.slice(i, i + BATCH);
        setProgress(`Uploading ${Math.min(i + BATCH, preview.length)} of ${preview.length}…`);
        const res = await api.post(`${BASE}/invitees`, { rows: batch.map((r) => r.data) });
        total.added += res.data.added;
        total.updated += res.data.updated;
        for (const e of res.data.errors) total.errors.push({ line: batch[e.index]?.line, email: batch[e.index]?.data.email, message: e.message });
      }
      return total;
    }, (t) => `${t.added} added, ${t.updated} updated${t.errors.length ? `, ${t.errors.length} skipped` : ""}`);
    setProgress(null);
    if (done) { setResult(done); setText(""); setFileName(""); onDone(); }
  };

  const downloadExample = () => {
    const url = URL.createObjectURL(new Blob([EXAMPLE + "\n"], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "internal-acco-list-example.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card title="Upload the internal acco list (CSV)" actions={<button className="btn btn-small" onClick={downloadExample}>Download example</button>}>
      <p className="muted">Column <strong>email</strong> is required; <strong>mi_no</strong>, name, gender, phone and college are optional (without mi_no the pass goes to the app account with that email). Uploading again adds new people and updates existing ones — nobody is removed.</p>
      <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} />
      <Field label="Or paste CSV">
        <textarea rows={4} value={text} onChange={(e) => { setText(e.target.value); setFileName(""); setResult(null); }} placeholder={EXAMPLE} />
      </Field>
      {(error || previewError) && <div className="notice notice-error">{error || previewError}</div>}
      {preview && (
        <>
          <Table
            rowKey={(r) => r.line}
            rows={preview.slice(0, 6)}
            columns={[
              { label: "Line", render: (r) => r.line, width: 60 },
              { label: "Email", render: (r) => r.data.email || <span className="muted">missing</span> },
              { label: "MI no.", render: (r) => r.data.mi_no || "—" },
              { label: "Name", render: (r) => r.data.full_name || "—" },
              { label: "College", render: (r) => r.data.college || "—" },
            ]}
          />
          {preview.length > 6 && <div className="muted small">…and {preview.length - 6} more.</div>}
          {progress && <div className="notice notice-info">{progress}</div>}
          <button className="btn btn-primary" disabled={busy || !preview.length} onClick={upload}>Upload {preview.length} person(s){fileName ? ` from ${fileName}` : ""}</button>
        </>
      )}
      {result && (
        <div className={`notice ${result.errors.length ? "notice-error" : "notice-info"}`}>
          {result.added} added, {result.updated} updated.
          {result.errors.length > 0 && <> Skipped: {result.errors.map((e) => `line ${e.line ?? "?"} (${e.email || "no email"}: ${e.message})`).join("; ")}</>}
        </div>
      )}
    </Card>
  );
}

const TABS = [
  { value: "all", label: "Everyone" },
  { value: "pending", label: "Not submitted" },
  { value: "submitted", label: "Submitted" },
  { value: "issued", label: "Pass made" },
  { value: "waiting", label: "Waiting for app signup" },
];

function People({ version, onChanged }) {
  const [filters, setFilters] = useState({ status: "all", q: "", page: 1 });
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState(null);
  const [busy, run] = useAction();
  const list = useLoad(() => api.get(`${BASE}/invitees`, filters), [filters, version]);
  const data = list.data;
  const fileUrl = (id, which) => appApiUrl(`${BASE}/invitees/${id}/file/${which}`);

  const reset = async (p) => {
    if (!confirmAction(`Let ${p.email} submit again?\n\nTheir pictures and their internal accommodation pass will be removed until they submit again.`)) return;
    if (await run(() => api.post(`${BASE}/invitees/${p.id}/reset`), "Cleared; they can submit again")) onChanged();
  };
  const remove = async (p) => {
    if (!confirmAction(`Remove ${p.email} from the list?\n\nThey can no longer sign in, and their portal pass is removed from the app.`)) return;
    if (await run(() => api.del(`${BASE}/invitees/${p.id}`), "Removed")) onChanged();
  };

  return (
    <Card title="People">
      <Tabs tabs={TABS} value={filters.status} onChange={(status) => setFilters({ ...filters, status, page: 1 })} />
      <form className="row" style={{ gap: 8, margin: "10px 0" }} onSubmit={(e) => { e.preventDefault(); setFilters({ ...filters, q: search.trim(), page: 1 }); }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search email, name, MI no., phone" style={{ flex: 1 }} />
        <button className="btn btn-small" type="submit">Search</button>
      </form>
      <Loading state={list}>
        {data && (
          <>
            <div className="muted small" style={{ marginBottom: 6 }}>{data.total} person(s)</div>
            <Table
              rowKey={(p) => p.id}
              rows={data.items}
              empty="Nobody here."
              columns={[
                { label: "Photo", width: 56, render: (p) => (p.photoUrl
                  ? <img src={fileUrl(p.id, "photo")} alt="" width="40" height="48" loading="lazy" style={{ borderRadius: 6, objectFit: "cover", cursor: "pointer" }} onClick={() => setViewing(p)} />
                  : <span className="muted small">—</span>) },
                { label: "Email", render: (p) => p.email },
                { label: "Name", render: (p) => p.fullName || "—" },
                { label: "MI no.", render: (p) => p.miNo || "—" },
                { label: "Status", render: (p) => (p.passIssuedAt ? <Badge value="pass made" tone="good" />
                  : p.submittedAt ? <Badge value="waiting for app" tone="warn" />
                  : <Badge value="not submitted" tone="plain" />) },
                { label: "Submitted", render: (p) => (p.submittedAt ? fmtDate(p.submittedAt) : "—") },
                { label: "", render: (p) => (
                  <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                    {p.submittedAt && <button className="btn btn-small" onClick={() => setViewing(p)}>View</button>}
                    {p.submittedAt && <button className="btn btn-small" disabled={busy} onClick={() => reset(p)}>Let them resubmit</button>}
                    <button className="btn btn-small btn-danger" disabled={busy} onClick={() => remove(p)}>Remove</button>
                  </div>
                ) },
              ]}
            />
            <Pager page={data.page} totalPages={Math.ceil(data.total / data.limit)} onChange={(page) => setFilters({ ...filters, page })} />
          </>
        )}
      </Loading>
      {viewing && (
        <Modal title={`${viewing.fullName || viewing.email}${viewing.miNo ? ` · ${viewing.miNo}` : ""}`} onClose={() => setViewing(null)} wide>
          <div className="row" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
            <figure style={{ margin: 0 }}>
              <figcaption className="muted small">Photo</figcaption>
              <a href={fileUrl(viewing.id, "original")} target="_blank" rel="noreferrer"><img src={fileUrl(viewing.id, "original")} alt="Photo" style={{ maxWidth: 260, maxHeight: 360, borderRadius: 8 }} /></a>
            </figure>
            <figure style={{ margin: 0, flex: 1, minWidth: 260 }}>
              <figcaption className="muted small">College ID card</figcaption>
              <a href={fileUrl(viewing.id, "id-card")} target="_blank" rel="noreferrer"><img src={fileUrl(viewing.id, "id-card")} alt="College ID card" style={{ maxWidth: "100%", maxHeight: 420, borderRadius: 8 }} /></a>
            </figure>
          </div>
          <p className="muted small">{viewing.email}{viewing.college ? ` · ${viewing.college}` : ""}{viewing.phone ? ` · ${viewing.phone}` : ""} · submitted {fmtDate(viewing.submittedAt)}</p>
        </Modal>
      )}
    </Card>
  );
}
