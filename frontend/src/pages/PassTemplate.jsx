import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { Card, Field, Loading, Page, Tabs, confirmAction, useAction, useLoad } from "../ui.jsx";
import { useCategories } from "../passCategories.js";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];
const SIDES = ["right", "left"];

const defaultDesign = (kind) => ({
  title: `${kind.name.toUpperCase()} PASS`.slice(0, 60),
  textColor: "#111111",
  topSpace: 16,
  photoSize: 32,
  qrSize: 32,
  mediaSide: "right",
  qrFirst: false,
  declaration: "",
});
const clamp = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
};
const lines = (text) => String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);

// A static 9×9 pattern standing in for the attendee's QR code.
const QR = "111111101100000101101110101101110101100000101111111101000000000110101011010110101001101011100010110100101";

// A to-scale sketch of the pass as the app draws it: the artwork fills the
// pass, then heading, details, photo, QR and declaration go on top.
function PassPreview({ artwork, design, declaration, note, kind }) {
  const w = 300;
  const media = (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center", width: `${Math.max(design.photoSize, design.qrSize)}%`, flex: "none" }}>
      {[
        <div key="photo" style={{ width: `${(design.photoSize / Math.max(design.photoSize, design.qrSize)) * 100}%`, aspectRatio: "0.87", background: "#d5d5d5", borderRadius: 4, display: "grid", placeItems: "center", fontSize: 9, color: "#555" }}>PHOTO</div>,
        <div key="qr" style={{ width: `${(design.qrSize / Math.max(design.photoSize, design.qrSize)) * 100}%`, aspectRatio: "1", background: "#fff", padding: 4, borderRadius: 4, display: "grid", gridTemplateColumns: "repeat(9, 1fr)", gap: 0 }}>
          {QR.slice(0, 81).split("").map((c, i) => <i key={i} style={{ background: c === "1" ? "#111" : "transparent" }} />)}
        </div>,
      ][design.qrFirst ? "reverse" : "slice"]()}
    </div>
  );
  const label = (text) => <div style={{ fontSize: 7, fontWeight: 800, letterSpacing: ".04em" }}>{text}</div>;
  const value = (text, size = 13) => <div style={{ fontSize: size, fontWeight: 900, lineHeight: 1.05, fontFamily: "Impact, 'Arial Narrow', sans-serif" }}>{text}</div>;
  const details = (
    <div style={{ flex: 1, display: "grid", gap: 7, alignContent: "start" }}>
      <div>{label("MI NUMBER")}{value("MI-ABC-0001", 16)}</div>
      <div>{label("NAME")}{value("AARAV SHARMA", 16)}</div>
      <div style={{ display: "flex", gap: 10 }}>
        <div>{label("GENDER")}{value("MALE", 10)}</div>
        <div>{label("PHONE")}{value("9999999999", 10)}</div>
      </div>
      <div>{label("COLLEGE")}{value("IIT BOMBAY", 10)}</div>
      <div>{label("EMAIL")}<div style={{ fontSize: 9, fontWeight: 700 }}>aarav@example.com</div></div>
    </div>
  );
  return (
    <div style={{ position: "relative", width: w, aspectRatio: "1 / 1.414", borderRadius: 10, overflow: "hidden", background: artwork ? "#ddd" : "linear-gradient(#f6ea8c, #f7a41c 70%, #f26b10)", color: design.textColor, flex: "none", boxShadow: "0 12px 30px rgb(0 0 0 / .3)" }}>
      {artwork && <img src={artwork} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
      <div style={{ position: "absolute", inset: 0, padding: "0 6%", display: "flex", flexDirection: "column" }}>
        <div style={{ height: `${design.topSpace}%`, flex: "none" }} />
        <div style={{ textAlign: "center", fontWeight: 900, fontSize: kind.passType === "accommodation" ? 17 : 16, fontFamily: "Impact, 'Arial Narrow', sans-serif", margin: "2px 0 10px" }}>{design.title}</div>
        <div style={{ display: "flex", gap: 10, flexDirection: design.mediaSide === "left" ? "row-reverse" : "row" }}>{details}{media}</div>
        <div style={{ marginTop: 10, fontSize: 6.5, lineHeight: 1.3, overflow: "hidden", flex: 1 }}>
          <div style={{ fontWeight: 900, fontSize: 10, textDecoration: "underline", marginBottom: 3 }}>DECLARATION:</div>
          <ol style={{ margin: 0, paddingLeft: 12 }}>{lines(design.declaration || declaration).map((l, i) => <li key={i}>{l}</li>)}</ol>
          {note && <div style={{ textAlign: "center", fontSize: 5, marginTop: 4, textTransform: "uppercase" }}>{note}</div>}
        </div>
      </div>
    </div>
  );
}

const readDimensions = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight, url });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file isn't a readable image.")); };
    img.src = url;
  });

// Picks the category from the URL; the pages below work on one category.
export default function PassTemplate() {
  const params = useParams();
  const categories = useCategories();
  const list = categories.data || [];
  const kind = list.find((c) => c.key === params.kind);
  if (categories.loading && !categories.data) return <Page title="Pass designs"><Loading state={categories} /></Page>;
  if (!list.length) return <Page title="Pass designs"><Card><p>No pass categories yet. <Link to="/passes/categories">Add one first.</Link></p></Card></Page>;
  if (!kind) return <Navigate to={`/passes/design/${list[0].key}`} replace />;
  return <CategoryDesign key={kind.key} kind={kind} categories={list} />;
}

function CategoryDesign({ kind, categories }) {
  const navigate = useNavigate();
  const current = useLoad(() => api.get("festival-admin/passes/template", { kind: kind.key }), [kind.key]);
  const config = useLoad(() => api.get("app-config/admin"));
  const [art, setArt] = useState(null); // { file, url, width, height }
  const [designDraft, setDesignDraft] = useState(null);
  const [declDraft, setDeclDraft] = useState(null);
  const [problem, setProblem] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, run] = useAction();
  const input = useRef(null);

  useEffect(() => () => art?.url && URL.revokeObjectURL(art.url), [art]);

  const passes = config.data?.config?.passes || {};
  const design = designDraft || { ...defaultDesign(kind), ...(passes.design?.[kind.key] || {}) };
  const decl = declDraft || { declaration: passes.declaration || "", declarationNote: passes.declarationNote || "" };
  const setDesign = (key, value) => setDesignDraft({ ...design, [key]: value });

  const choose = async (file) => {
    setProblem("");
    if (!file) return;
    if (!TYPES.includes(file.type)) return setProblem("Use a PNG, JPEG or WebP image.");
    if (file.size > MAX_BYTES) return setProblem("The image must be under 5 MB.");
    try {
      const { width, height, url } = await readDimensions(file);
      if (width < 400 || height < 200) {
        URL.revokeObjectURL(url);
        return setProblem(`The image is ${width} × ${height}. It must be at least 400 × 200 pixels.`);
      }
      if (width * height > 20_000_000) {
        URL.revokeObjectURL(url);
        return setProblem("The image is larger than 20 megapixels.");
      }
      setArt({ file, url, width, height });
    } catch (err) {
      setProblem(err.message);
    }
  };

  const publishArt = async () => {
    if (!art) return;
    if (!confirmAction(`Use this background for every ${kind.name} pass in the app?`)) return;
    const form = new FormData();
    form.append("artwork", art.file, art.file.name);
    const result = await run(() => api.upload(`festival-admin/passes/template?kind=${kind.key}`, form), `${kind.name}: background published to the app`);
    if (result) {
      setArt(null);
      current.reload();
    }
  };

  const saveDesign = async () => {
    const clean = {
      title: String(design.title || "").trim().slice(0, 60) || defaultDesign(kind).title,
      textColor: /^#[0-9a-f]{6}$/i.test(design.textColor) ? design.textColor : "#111111",
      topSpace: clamp(design.topSpace, 0, 40, 16),
      photoSize: clamp(design.photoSize, 20, 45, 32),
      qrSize: clamp(design.qrSize, 24, 45, 32),
      mediaSide: SIDES.includes(design.mediaSide) ? design.mediaSide : "right",
      qrFirst: Boolean(design.qrFirst),
      declaration: String(design.declaration || "").trim(),
    };
    const value = { ...passes, design: { ...(passes.design || {}), [kind.key]: clean } };
    const ok = await run(() => api.put("app-config/passes", { value }), `${kind.name}: design saved, live in the app now`);
    if (ok) { setDesignDraft(null); config.reload(); }
  };

  const saveDeclaration = async () => {
    const value = { ...passes, declaration: decl.declaration.trim(), declarationNote: decl.declarationNote.trim() };
    const ok = await run(() => api.put("app-config/passes", { value }), "Declaration saved for every pass");
    if (ok) { setDeclDraft(null); config.reload(); }
  };

  const live = current.data;
  const artwork = art?.url || live?.image_url;
  const landscape = art && art.height < art.width;

  return (
    <Page
      title="Pass designs"
      subtitle="Each pass category has its own background (logo and colours) and its own heading. The app draws the attendee's details, photo, QR and the declaration on top. Changes need no app release."
    >
      <Tabs tabs={categories.map((c) => ({ value: c.key, label: c.name }))} value={kind.key} onChange={(k) => navigate(`/passes/design/${k}`)} />
      <div className="grid-2">
        <Card title={`Preview: ${kind.name} pass`}>
          <Loading state={config}>
            <div className="pass-preview-wrap">
              <PassPreview artwork={artwork} design={design} declaration={decl.declaration} note={decl.declarationNote} kind={kind} />
              <div className="stack">
                {art ? <span className="notice notice-info">Previewing the new background (not published yet).</span>
                  : live ? <span className="muted small">{`Background version ${live.version?.slice(0, 8)}`}</span>
                  : <span className="muted small">No background yet. The app shows a plain colour until one is uploaded.</span>}
                <span className="muted small">Sample attendee. Text is drawn by the app; keep it out of the artwork.</span>
              </div>
            </div>
          </Loading>
        </Card>

        <div className="stack">
          <Card title="Background">
            <div
              className={`dropzone ${drag ? "drag" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files?.[0]); }}
            >
              <strong>Drop the background here</strong>
              <span className="muted small">PNG, JPEG or WebP · up to 5 MB. Portrait A-size (about 1240 × 1754 px) with the logo at the top and only the colours below.</span>
              <div><button className="btn" onClick={() => input.current?.click()}>Choose file</button></div>
              <input ref={input} type="file" accept={TYPES.join(",")} hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            {problem && <div className="notice notice-error">{problem}</div>}
            {art && (
              <div className="stack">
                <span><strong>{art.file.name}</strong> <span className="muted small">{art.width} × {art.height} px · {(art.file.size / 1024).toFixed(0)} KB</span></span>
                {landscape && <div className="notice">Landscape artwork gets cropped on the portrait pass.</div>}
                <div className="row">
                  <button className="btn btn-primary" disabled={busy} onClick={publishArt}>{busy ? "Publishing…" : "Publish background"}</button>
                  <button className="btn" disabled={busy} onClick={() => setArt(null)}>Discard</button>
                </div>
              </div>
            )}
          </Card>

          <Card title="Heading and layout" actions={<button className="btn btn-primary" disabled={busy || !designDraft} onClick={saveDesign}>Save design</button>}>
            <div className="stack">
              <Field label="Heading on the pass"><input value={design.title} maxLength={60} onChange={(e) => setDesign("title", e.target.value)} /></Field>
              <label className="row">Text colour <input type="color" value={design.textColor} onChange={(e) => setDesign("textColor", e.target.value)} /> <code>{design.textColor}</code></label>
              <label className="stack"><span>Space for the logo at the top: <strong>{design.topSpace}%</strong> of the height</span>
                <input type="range" min="0" max="40" value={design.topSpace} onChange={(e) => setDesign("topSpace", Number(e.target.value))} /></label>
              <label className="stack"><span>Photo size: <strong>{design.photoSize}%</strong> of the width</span>
                <input type="range" min="20" max="45" value={design.photoSize} onChange={(e) => setDesign("photoSize", Number(e.target.value))} /></label>
              <label className="stack"><span>QR size: <strong>{design.qrSize}%</strong> of the width</span>
                <input type="range" min="24" max="45" value={design.qrSize} onChange={(e) => setDesign("qrSize", Number(e.target.value))} /></label>
              <label className="row">Photo and QR on the
                <select value={design.mediaSide} onChange={(e) => setDesign("mediaSide", e.target.value)}>{SIDES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <label className="row"><input type="checkbox" checked={design.qrFirst} onChange={(e) => setDesign("qrFirst", e.target.checked)} /> QR above the photo</label>
              <Field label="Declaration for this category only" hint="Leave empty to use the common declaration below. One point per line.">
                <textarea rows={3} value={design.declaration} onChange={(e) => setDesign("declaration", e.target.value)} />
              </Field>
              {designDraft && <button className="btn" onClick={() => setDesignDraft(null)}>Discard changes</button>}
            </div>
          </Card>
        </div>
      </div>

      <Card title="Common declaration (every pass)" actions={<button className="btn btn-primary" disabled={busy || !declDraft} onClick={saveDeclaration}>Save declaration</button>}>
        <Field label="Declaration points" full hint="One point per line, numbered on the pass.">
          <textarea rows={6} maxLength={3000} value={decl.declaration} onChange={(e) => setDeclDraft({ ...decl, declaration: e.target.value })} />
        </Field>
        <Field label="Small note under it" full>
          <input value={decl.declarationNote} maxLength={200} onChange={(e) => setDeclDraft({ ...decl, declarationNote: e.target.value })} />
        </Field>
      </Card>
    </Page>
  );
}
