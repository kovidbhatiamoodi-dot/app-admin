import { useState } from "react";
import { api } from "../api.js";
import { Badge, Card, Loading, Page, Pager, Table, fmtDate, useAction, useLoad } from "../ui.jsx";

const cell = (value) => {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

// Everyone who has opened their pass page in the app, with when they first
// did. Recorded by the server when the pass page loads, so it covers every
// installed app version.
export default function PassOpens() {
  const [filters, setFilters] = useState({ q: "", page: 1 });
  const list = useLoad(() => api.get("festival-admin/passes/opens", filters), [filters]);
  const [busy, run] = useAction();

  const download = () =>
    run(async () => {
      const data = await api.get("festival-admin/passes/opens", { q: filters.q, all: "1" });
      const header = ["MI number", "Name", "Email", "First opened", "Last opened", "Opens", "Had a pass"];
      const rows = data.opens.map((o) => [
        o.miNo, o.fullName, o.email,
        o.firstOpenedAt ? new Date(o.firstOpenedAt).toISOString() : "",
        o.lastOpenedAt ? new Date(o.lastOpenedAt).toISOString() : "",
        o.opens, o.hadPass ? "yes" : "no",
      ]);
      const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv + "\r\n"], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "pass-page-opens.csv";
      a.click();
      URL.revokeObjectURL(url);
    }, "CSV downloaded");

  return (
    <Page
      title="Pass page opens"
      subtitle="Who has opened their pass page in the app, and when they first did. Newest first."
      actions={<button className="btn" disabled={busy || !list.data?.total} onClick={download}>{busy ? "Preparing…" : "Download CSV"}</button>}
    >
      <Card title={`Opened by${list.data ? `: ${list.data.total}` : ""}`}>
        <div className="filters">
          <input placeholder="Search MI number, email or name" value={filters.q} onChange={(e) => setFilters({ q: e.target.value, page: 1 })} />
        </div>
        <Loading state={list}>
          <Table
            rowKey={(r) => `${r.miNo}-${r.email}-${r.firstOpenedAt}`}
            rows={list.data?.opens}
            empty="Nobody has opened the pass page yet."
            columns={[
              { label: "MI no.", render: (r) => r.miNo || "—" },
              { label: "Name", render: (r) => r.fullName || "—" },
              { label: "Email", render: (r) => r.email || "—" },
              { label: "First opened", render: (r) => fmtDate(r.firstOpenedAt) },
              { label: "Last opened", render: (r) => fmtDate(r.lastOpenedAt) },
              { label: "Opens", render: (r) => r.opens },
              { label: "Pass", render: (r) => <Badge value={r.hadPass ? "issued" : "none yet"} tone={r.hadPass ? "good" : "plain"} /> },
            ]}
          />
          <Pager page={list.data?.page} totalPages={list.data?.totalPages} onChange={(page) => setFilters({ ...filters, page })} />
        </Loading>
      </Card>
    </Page>
  );
}
