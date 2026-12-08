import { useState } from "react";
import { api } from "../api.js";
import { Badge, Loading, Page, Pager, Table, Tabs, fmtDate, useAction, useLoad } from "../ui.jsx";
import { PASS_TYPES, PASS_KINDS } from "../passTypes.js";

export default function IssuedPasses({ passType = "day" }) {
  const kind = PASS_TYPES[passType];
  const isStay = passType === "accommodation";
  const [filters, setFilters] = useState({ status: "", day: "", kind: "", search: "", page: 1 });
  const list = useLoad(() => api.get("festival-admin/passes/issued", { ...filters, passType }), [filters, passType]);
  const [busy, run] = useAction();
  const data = list.data;
  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;
  const update = (patch) => setFilters({ ...filters, ...patch, page: patch.page ?? 1 });

  const revoke = async (p) => {
    const reason = window.prompt(`Revoke ${p.fullName || p.miNo}'s ${isStay ? "accommodation" : p.day} pass? The app will show "Pass unavailable". Reason (kept on record):`);
    if (reason === null) return;
    await run(() => api.post(`festival-admin/passes/issued/${p._id}/revoke`, { reason }), "Pass revoked");
    list.reload();
  };
  const restore = async (p) => {
    await run(() => api.post(`festival-admin/passes/issued/${p._id}/restore`), "Pass restored");
    list.reload();
  };

  return (
    <Page title={`${kind.name}: issued`} subtitle={`${kind.who} These are the passes as attendees see them in the app. Revoke one to stop it being shown; the gate must still check the MI number.`}>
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
        <select aria-label="Pass category" value={filters.kind} onChange={(e) => update({ kind: e.target.value, day: "" })}>
          <option value="">All categories</option>
          {Object.values(PASS_KINDS).filter((k) => k.passType === passType).map((k) => <option key={k.key} value={k.key}>{k.tab}</option>)}
        </select>
        {!isStay && !filters.kind && (
          <select value={filters.day} onChange={(e) => update({ day: e.target.value })}>
            <option value="">All validity labels</option>
            {data?.days?.map((d) => <option key={d}>{d}</option>)}
          </select>
        )}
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
            ...(isStay ? [] : [{ label: "Validity / category", key: "day" }]),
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
