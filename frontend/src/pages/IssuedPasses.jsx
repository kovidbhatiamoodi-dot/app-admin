import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { Badge, Loading, Page, Pager, Table, Tabs, fmtDate, useAction, useLoad } from "../ui.jsx";
import { useCategories, validity } from "../passCategories.js";

// Passes as attendees see them, one tab per pass category.
export default function IssuedPasses() {
  const params = useParams();
  const navigate = useNavigate();
  const categories = useCategories();
  const category = (categories.data || []).find((c) => c.key === params.kind) || null;
  const key = category?.key || "";
  const [filters, setFilters] = useState({ status: "", search: "", page: 1 });
  const list = useLoad(() => (key ? api.get("festival-admin/passes/issued", { ...filters, category: key }) : Promise.resolve(null)), [filters, key]);
  const [busy, run] = useAction();
  const data = list.data;
  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;
  const update = (patch) => setFilters({ ...filters, ...patch, page: patch.page ?? 1 });

  const revoke = async (p) => {
    const reason = window.prompt(`Revoke ${p.fullName || p.miNo}'s ${category?.name || p.day} pass? It disappears from their app. Reason (kept on record):`);
    if (reason === null) return;
    await run(() => api.post(`festival-admin/passes/issued/${p._id}/revoke`, { reason }), "Pass revoked");
    list.reload();
  };
  const restore = async (p) => {
    await run(() => api.post(`festival-admin/passes/issued/${p._id}/restore`), "Pass restored");
    list.reload();
  };

  if (categories.data?.length && !category) return <Navigate to={`/passes/issued/${categories.data[0].key}`} replace />;

  return (
    <Page title="Issued passes" subtitle="The passes as attendees see them in the app. A pass shows only while its category is valid. Revoking one removes it from the attendee's app straight away (Restore brings it back); the gate must still check the MI number.">
      <Loading state={categories}>
        <Tabs tabs={(categories.data || []).map((c) => ({ value: c.key, label: c.name, count: c.issued }))} value={key} onChange={(k) => { setFilters({ status: "", search: "", page: 1 }); navigate(`/passes/issued/${k}`); }} />
        {category && <p className="muted small">Valid: {validity(category)}</p>}
      </Loading>
      <Tabs
        value={filters.status}
        onChange={(status) => update({ status })}
        tabs={[
          { value: "", label: "All" },
          { value: "verified", label: "Verified", count: data?.counts?.verified ?? 0 },
          { value: "verification_pending", label: "Pending", count: data?.counts?.verification_pending ?? 0 },
          { value: "revoked", label: "Revoked", count: data?.counts?.revoked ?? 0 },
        ]}
      />
      <div className="filters">
        <input placeholder="MI number or name" value={filters.search} onChange={(e) => update({ search: e.target.value })} />
      </div>
      <Loading state={list}>
        <Table
          rows={data?.rows}
          empty="No passes yet. Upload a CSV to issue passes; one shows here once its MI number matches an app account."
          columns={[
            { label: "Attendee", render: (p) => (
              <div className="row">
                {p.photoUrl ? <img src={p.photoUrl} alt="" width="36" height="36" style={{ borderRadius: 6, objectFit: "cover" }} /> : null}
                <div><strong>{p.fullName || p.userId?.full_name || "—"}</strong><div className="muted small">{p.userId?.email}</div></div>
              </div>
            ) },
            { label: "MI no.", render: (p) => p.miNo || p.userId?.mi_no || "—" },
            { label: "Label", key: "day" },
            { label: "Status", render: (p) => (<div><Badge value={p.status} />{p.revokeReason && <div className="muted small">{p.revokeReason}</div>}</div>) },
            { label: "Verified", render: (p) => fmtDate(p.verifiedAt) },
            { label: "", render: (p) => p.status === "revoked"
              ? <button className="btn btn-small" disabled={busy} onClick={() => restore(p)}>Restore</button>
              : <button className="btn btn-small btn-danger" disabled={busy} onClick={() => revoke(p)}>Revoke</button> },
          ]}
        />
        <Pager page={filters.page} totalPages={totalPages} onChange={(page) => setFilters({ ...filters, page })} />
      </Loading>
    </Page>
  );
}
