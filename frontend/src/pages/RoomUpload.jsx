import { useState } from "react";
import { api } from "../api.js";
import { roomsFromCsv } from "../csv.js";
import { Card, Field, Loading, Page, Pager, Table, useAction, useLoad } from "../ui.jsx";

const BATCH = 100; // the backend takes up to 100 rows per request
const EXAMPLE = "mi_no,name,hostel,room\nMI-12345,Asha Rao,12,A-204";

// Upload which hostel and room each accommodation attendee is in. The app
// shows it in large type on the attendee's profile.
export default function RoomUpload() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [filters, setFilters] = useState({ q: "", page: 1 });
  const list = useLoad(() => api.get("festival-admin/passes/rooms", filters), [filters]);
  const [busy, run] = useAction();

  let preview = null;
  let previewError = "";
  if (text.trim()) {
    try {
      preview = roomsFromCsv(text);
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
    const url = URL.createObjectURL(new Blob([EXAMPLE + "\n"], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "rooms-example.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const upload = async () => {
    if (!preview?.length) return;
    setError("");
    setResult(null);
    const total = { added: 0, updated: 0, errors: [] };
    const done = await run(async () => {
      for (let i = 0; i < preview.length; i += BATCH) {
        const batch = preview.slice(i, i + BATCH);
        setProgress(`Uploading ${Math.min(i + BATCH, preview.length)} of ${preview.length}…`);
        const res = await api.post("festival-admin/passes/rooms/upload", { rows: batch.map((r) => r.data) });
        total.added += res.data.added;
        total.updated += res.data.updated;
        for (const e of res.data.errors) total.errors.push({ line: batch[e.index]?.line, message: e.message, mi: batch[e.index]?.data.mi_no });
      }
      return total;
    }, (t) => `${t.added + t.updated} room(s) saved${t.errors.length ? `, ${t.errors.length} row(s) skipped` : ""}`);
    setProgress(null);
    if (done) {
      setResult(done);
      list.reload();
    }
  };

  return (
    <Page
      title="Rooms: upload CSV"
      subtitle="Which hostel and room each attendee stays in. It shows in large type on their profile in the app, matched by MI number."
    >
      <Card title="1. Choose the CSV" actions={<button className="btn btn-small" onClick={downloadExample}>Download example</button>}>
        <p className="muted">Columns: MI number, name, hostel, room. A hostel written as just a number becomes "Hostel 12". Uploading an MI number again moves that person to the new room.</p>
        <input type="file" accept=".csv,text/csv" onChange={(e) => readFile(e.target.files?.[0])} />
        <Field label="Or paste CSV">
          <textarea rows={6} value={text} onChange={(e) => { setText(e.target.value); setFileName(""); setResult(null); }} placeholder={EXAMPLE} />
        </Field>
        {(error || previewError) && <div className="notice notice-error">{error || previewError}</div>}
      </Card>

      {preview && (
        <Card
          title={`2. Check and upload: ${preview.length} row(s)${fileName ? ` from ${fileName}` : ""}`}
          actions={<button className="btn btn-primary" disabled={busy || !preview.length} onClick={upload}>Upload {preview.length} room(s)</button>}
        >
          {progress && <div className="notice notice-info">{progress}</div>}
          <Table
            rowKey={(r) => r.line}
            rows={preview.slice(0, 8)}
            columns={[
              { label: "Line", render: (r) => r.line, width: 60 },
              { label: "MI no.", render: (r) => r.data.mi_no || "—" },
              { label: "Name", render: (r) => r.data.full_name || "—" },
              { label: "Hostel", render: (r) => r.data.hostel || "—" },
              { label: "Room", render: (r) => r.data.room || "—" },
            ]}
          />
          {preview.length > 8 && <div className="muted small">…and {preview.length - 8} more.</div>}
        </Card>
      )}

      {result && (
        <Card title="Result">
          <p><strong>{result.added}</strong> new, <strong>{result.updated}</strong> updated. Attendees see their room on their profile the next time they open it.</p>
          {result.errors.length > 0 && (
            <>
              <div className="notice notice-error">{result.errors.length} row(s) were skipped. Fix them in the sheet and upload again.</div>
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

      <Card title={`Allotted rooms${list.data ? `: ${list.data.total}` : ""}`}>
        <div className="filters">
          <input placeholder="Search MI number, name, hostel or room" value={filters.q} onChange={(e) => setFilters({ q: e.target.value, page: 1 })} />
        </div>
        <Loading state={list}>
          <Table
            rowKey={(r) => r._id}
            rows={list.data?.rooms}
            empty="No rooms uploaded yet."
            columns={[
              { label: "MI no.", render: (r) => r.miNo },
              { label: "Name", render: (r) => r.fullName || "—" },
              { label: "Hostel", render: (r) => r.hostel },
              { label: "Room", render: (r) => r.room },
            ]}
          />
          <Pager page={list.data?.page} totalPages={list.data?.totalPages} onChange={(page) => setFilters({ ...filters, page })} />
        </Loading>
      </Card>
    </Page>
  );
}
