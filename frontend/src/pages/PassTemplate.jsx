import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { Card, Field, Loading, Page, Tabs, confirmAction, useAction, useLoad } from "../ui.jsx";
import { useCategories } from "../passCategories.js";
import PassPreview from "../PassPreview.jsx";
import PassLayoutDesigner from "../PassLayoutDesigner.jsx";
import { previewArtworkUrl } from "../passPreviewLayout.js";
import { cleanDesign, editableDesign, passGeometry, readablePassDesign, referenceDesign } from "../passDesign.js";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];
const SIDES = ["right", "left"];
// Same defaults as the app (faster and darker than the first builds).
const WATERMARK_DEFAULTS = { speed: 5, opacity: 40, color: "#3a3a3a", size: 11 };
const QR_MARGIN_DEFAULT = 1;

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
  const [wmDraft, setWmDraft] = useState(null);
  const [qrMarginDraft, setQrMarginDraft] = useState(null);
  const [problem, setProblem] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, run] = useAction();
  const [declarationMeasure, setDeclarationMeasure] = useState(null);
  const measureDeclaration = useCallback((next) => setDeclarationMeasure((previous) =>
    previous?.scale === next.scale && previous?.naturalHeight === next.naturalHeight && previous?.availableHeight === next.availableHeight ? previous : next), []);
  const input = useRef(null);

  useEffect(() => () => art?.url && URL.revokeObjectURL(art.url), [art]);
  useEffect(() => { setArt(null); setDesignDraft(null); setDeclDraft(null); setWmDraft(null); setQrMarginDraft(null); setProblem(""); }, [kind.key]);

  const passes = config.data?.config?.passes || {};
  const design = designDraft || editableDesign(passes.design?.[kind.key], kind);
  const decl = declDraft || { declaration: passes.declaration || "", declarationNote: passes.declarationNote || "" };
  const setDesign = (key, value) => setDesignDraft({ ...design, [key]: value });
  const watermark = wmDraft || { ...WATERMARK_DEFAULTS, ...(passes.watermark || {}) };
  const setWatermark = (key, value) => setWmDraft({ ...watermark, [key]: value });
  const qrMargin = qrMarginDraft ?? (typeof passes.qrMargin === "number" ? passes.qrMargin : QR_MARGIN_DEFAULT);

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
    const clean = cleanDesign(design, kind);
    const value = { ...passes, design: { ...(passes.design || {}), [kind.key]: clean } };
    const ok = await run(() => api.put("app-config/passes", { value }), `${kind.name}: design saved, live in the app now`);
    if (ok) { setDesignDraft(null); config.reload(); }
  };

  const saveDeclaration = async () => {
    const value = { ...passes, declaration: decl.declaration.trim(), declarationNote: decl.declarationNote.trim() };
    const ok = await run(() => api.put("app-config/passes", { value }), "Declaration saved for every pass");
    if (ok) { setDeclDraft(null); config.reload(); }
  };

  const saveWatermark = async () => {
    const value = { ...passes, watermark: {
      speed: Number(watermark.speed), opacity: Number(watermark.opacity), color: watermark.color, size: Number(watermark.size),
    } };
    const ok = await run(() => api.put("app-config/passes", { value }), "Watermark saved, live in the app now");
    if (ok) { setWmDraft(null); config.reload(); }
  };

  const saveQrMargin = async () => {
    const value = { ...passes, qrMargin: Number(qrMargin) };
    const ok = await run(() => api.put("app-config/passes", { value }), "QR margin saved, live in the app now");
    if (ok) { setQrMarginDraft(null); config.reload(); }
  };

  const live = current.data;
  const artwork = previewArtworkUrl(art?.url || live?.image_url, import.meta.env.DEV, window.location.hostname);
  const landscape = art && art.height < art.width;
  const geometry = passGeometry(design);
  const reference = `${import.meta.env.BASE_URL}pass-references/${kind.key.startsWith("day-") ? "visitor" : "special"}.jpg`;
  const changeKind = (key) => {
    if ((art || designDraft || declDraft) && !confirmAction("Discard the unsaved background, design and declaration changes?")) return;
    navigate(`/passes/design/${key}`);
  };

  return (
    <Page
      title="Pass designs"
      subtitle="Design and publish independent text, photo, QR and declaration areas for each pass category. Updated attendee apps use this exact geometry."
    >
      <Tabs tabs={categories.map((c) => ({ value: c.key, label: c.name }))} value={kind.key} onChange={changeKind} />
      <Card title="Moving watermark (every pass)" actions={<button className="btn btn-primary" disabled={busy || !wmDraft || !config.data} onClick={saveWatermark}>Save watermark</button>}>
        <div className="stack">
          <span className="muted small">The "MOOD INDIGO • MI number" text that slides across every pass (never over the QR). Applies to all categories, live on app 1.2.7 and newer.</span>
          <label className="stack"><span>Speed: <strong>{watermark.speed} s</strong> per slide (lower = faster)</span>
            <input type="range" min="1" max="30" step="0.5" value={watermark.speed} onChange={(e) => setWatermark("speed", Number(e.target.value))} /></label>
          <label className="stack"><span>Darkness: <strong>{watermark.opacity}%</strong></span>
            <input type="range" min="5" max="85" value={watermark.opacity} onChange={(e) => setWatermark("opacity", Number(e.target.value))} /></label>
          <label className="stack"><span>Text size: <strong>{watermark.size}</strong></span>
            <input type="range" min="8" max="20" value={watermark.size} onChange={(e) => setWatermark("size", Number(e.target.value))} /></label>
          <label className="row">Colour <input type="color" value={watermark.color} onChange={(e) => setWatermark("color", e.target.value)} /> <code>{watermark.color}</code></label>
          <div style={{ position: "relative", height: 56, overflow: "hidden", borderRadius: 8, background: "linear-gradient(#f8ee92, #f7a51e)" }} aria-hidden="true">
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", whiteSpace: "nowrap", fontFamily: "Anton, sans-serif", fontSize: watermark.size * 1.4, letterSpacing: 1, color: watermark.color, opacity: watermark.opacity / 100 }}>
              {"MOOD INDIGO  •  MI-12345  •  ".repeat(6)}
            </div>
          </div>
          {wmDraft && <div className="row"><button className="btn" onClick={() => setWmDraft(null)}>Discard changes</button>
            <button className="btn" onClick={() => setWmDraft({ ...WATERMARK_DEFAULTS })}>Reset to default</button></div>}
        </div>
      </Card>
      <Card title="QR margin (every pass)" actions={<button className="btn btn-primary" disabled={busy || qrMarginDraft == null || !config.data} onClick={saveQrMargin}>Save QR margin</button>}>
        <div className="stack">
          <span className="muted small">White space inside the QR box, around the code. 0% = the code fills the box completely. If gate scanners struggle to read passes, raise it to 3–5%. Applies to all categories, live on app 1.2.7 and newer (older builds keep 11%). The preview below shows it.</span>
          <label className="stack"><span>Margin: <strong>{qrMargin}%</strong> of the QR box</span>
            <input type="range" min="0" max="15" step="0.5" value={qrMargin} onChange={(e) => setQrMarginDraft(Number(e.target.value))} /></label>
          {qrMarginDraft != null && <div className="row"><button className="btn" onClick={() => setQrMarginDraft(null)}>Discard changes</button></div>}
        </div>
      </Card>
      <PassLayoutDesigner qrMargin={qrMargin} key={kind.key} kind={kind} artwork={artwork} artworkFile={art?.file} publishedTemplate={live} onPublished={() => { setArt(null); current.reload(); }} onChooseFile={choose} artworkName={art?.file.name} problem={problem} />
      <details className="legacy-pass-settings">
      <summary>Older app builds — fixed layout settings</summary>
      <div className="notice notice-info">
        <strong>Controls supported by the current app</strong>
        <p>Background, heading, text colour, logo space, photo/QR sizes, left/right placement, photo/QR order and declaration text can be published here without an app release.</p>
        <p>Individual attendee field positions, fonts, labels, visibility and free QR coordinates are fixed in the attendee app. The reference's square photo and field omissions also need renderer support. Those settings cannot take effect through admin-only changes.</p>
      </div>
      <div className="grid-2">
        <Card title={`Preview: ${kind.name} pass`}>
          <Loading state={config}>
            <Loading state={current}>
            <div className="pass-preview-wrap">
              <PassPreview artwork={artwork} design={design} declaration={decl.declaration} note={decl.declarationNote} kind={kind} onDeclarationMeasure={measureDeclaration} />
              <div className="stack">
                {art ? <span className="notice notice-info">Previewing the new background (not published yet).</span>
                  : live ? <span className="muted small">{`Background version ${live.version?.slice(0, 8)}`}</span>
                  : <span className="muted small">No background yet. The app shows a plain colour until one is uploaded.</span>}
                <span className="muted small">Sample attendee and illustrative QR, not valid for entry. Preview follows the current app's spacing and media scaling; font rendering may vary by device. The moving watermark is omitted.</span>
                <span className="muted small">Effective photo width: {(geometry.photoW / geometry.w * 100).toFixed(1)}% · QR width: {(geometry.qrW / geometry.w * 100).toFixed(1)}%. The app shrinks both when needed to leave room for the declaration.</span>
                {declarationMeasure && <span className="muted small">Declaration size: {Math.round(declarationMeasure.scale * 100)}% · {(7.8 * declarationMeasure.scale).toFixed(1)} px text in this 300 px preview.</span>}
                {declarationMeasure?.scale < .75 && <div role="status" className="notice notice-error">
                  <strong>The declaration is too small to read.</strong>
                  <p>The details and media leave only {Math.round(declarationMeasure.availableHeight)} px for it. Move them upward or reduce photo/QR sizes.</p>
                  <button className="btn" disabled={busy} onClick={() => setDesignDraft(readablePassDesign(design, declarationMeasure.naturalHeight))}>Fix declaration spacing</button>
                  <p className="small">Keeps all declaration text. Check the preview against your background before saving; reducing top space can overlap a printed heading. Very long declarations may still need shorter wording.</p>
                </div>}
              </div>
            </div>
            </Loading>
          </Loading>
          <details className="pass-reference">
            <summary>Compare with your supplied designs</summary>
            <a href={reference} target="_blank" rel="noreferrer"><img src={reference} alt="User-supplied reference pass designs, including sample text and photo/QR placeholders" /></a>
            <p className="muted small">Reference only. Upload the original clean artwork for the logo, textures and exact colours. If it already contains the heading, enable “Heading is printed on the background.” These screenshots contain sample attendee text and grey placeholders and must not be published as a background.</p>
          </details>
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

          <Card title="Heading and layout" actions={<button className="btn btn-primary" disabled={busy || !designDraft || !config.data} onClick={saveDesign}>Save design</button>}>
            <div className="stack">
              <button className="btn" disabled={busy || !config.data} onClick={() => {
                if (designDraft && !confirmAction("Replace this unsaved design with the reference settings?")) return;
                setDesignDraft({ ...design, ...referenceDesign(kind) });
              }}>Apply reference text and layout preset</button>
              <span className="muted small">Sets the heading and declaration from the reference, with right-hand photo/QR and 24% logo space and media sizes. Review the preview, upload clean artwork, then save. Fixed app geometry limits an exact match.</span>
              <label className="row"><input type="checkbox" checked={Boolean(design.headingInArtwork)} onChange={(e) => setDesign("headingInArtwork", e.target.checked)} /> Heading is printed on the background</label>
              <span className="muted small">Prevents a second heading being drawn on top of the artwork. The current app keeps its title row spacing.</span>
              <Field label="Heading on the pass" hint="Line breaks are supported. The app scales the heading into a fixed-height row."><textarea rows={2} disabled={design.headingInArtwork} value={design.title} maxLength={60} onChange={(e) => setDesign("title", e.target.value)} /></Field>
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
              <Field label="Declaration for this kind only" hint="Leave empty to use the common declaration below. One point per line.">
                <textarea rows={5} maxLength={3000} value={design.declaration} onChange={(e) => setDesign("declaration", e.target.value)} />
              </Field>
              {designDraft && <button className="btn" onClick={() => setDesignDraft(null)}>Discard changes</button>}
            </div>
          </Card>
        </div>
      </div>

      <Card title="Common declaration (every pass)" actions={<button className="btn btn-primary" disabled={busy || !declDraft || !config.data} onClick={saveDeclaration}>Save declaration</button>}>
        <Field label="Declaration points" full hint="One point per line, numbered on the pass.">
          <textarea rows={6} maxLength={3000} value={decl.declaration} onChange={(e) => setDeclDraft({ ...decl, declaration: e.target.value })} />
        </Field>
        <Field label="Small note under it" full>
          <input value={decl.declarationNote} maxLength={200} onChange={(e) => setDeclDraft({ ...decl, declarationNote: e.target.value })} />
        </Field>
      </Card>
      </details>
    </Page>
  );
}
