import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PREVIEW_ASPECT, PREVIEW_FONTS, previewDraftKey, publishLayoutErrors, referencePreviewLayout, restorePreviewLayout, updatePreviewElement } from './passPreviewLayout.js';
import { Card, Field, confirmAction, useAction } from './ui.jsx';
import { api } from './api.js';

const W = 1000;
const H = W * PREVIEW_ASPECT;
const QR = '111111101100000101101110101101110101100000101111111101000000000110101011010110101001101011100010110100101';

function ElementContent({ element, qrMargin = 1 }) {
  if (element.type === 'photo' || (element.type === 'qr' && element.placeholder)) return <div style={{ width: '100%', height: '100%', background: element.background }} />;
  // Same as the app: the code fills the box, with the admin's QR margin inside it.
  if (element.type === 'qr') return <div style={{ background: '#fff', width: '100%', height: '100%', padding: `${qrMargin}%`, display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)' }}>
    {QR.slice(0, 81).split('').map((cell, i) => <i key={i} style={{ background: cell === '1' ? '#111' : '#fff' }} />)}
  </div>;
  const valueStyle = { fontSize: element.fontSize * 10, lineHeight: element.lineHeight, fontWeight: element.bold ? 700 : 400,
    fontFamily: PREVIEW_FONTS[element.font], fontStyle: 'normal', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: element.color, textAlign: element.align };
  const label = element.label && <div style={{ fontFamily: 'PassAnton, sans-serif', fontStyle: 'normal', fontSize: element.labelSize * 10, fontWeight: 700, lineHeight: 1.1, marginBottom: element.type === 'declaration' ? 10 : 0 }}>{element.label}</div>;
  if (element.type === 'declaration') return <div style={valueStyle}>
    {label}
    <ol style={{ margin: 0, paddingLeft: 21 }}>
      {element.text.split('\n').filter((line) => line.trim()).map((line, i) => <li key={i} style={{ paddingLeft: 1, marginBottom: 7 }}>{line}</li>)}
    </ol>
  </div>;
  return <div style={valueStyle}>{label}<div>{element.text}</div></div>;
}

function CanvasElement({ element, selected, guides, onSelect, onChange, onOverflow, qrMargin }) {
  const content = useRef(null);
  const drag = useRef(null);
  useLayoutEffect(() => {
    const node = content.current;
    if (!node) return;
    const measure = () => onOverflow(element.id, node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    let mounted = true;
    document.fonts?.ready.then(() => mounted && measure());
    return () => { mounted = false; observer.disconnect(); };
  }, [element, onOverflow]);
  if (!element.visible) return null;
  return <div role="button" tabIndex={0} aria-label={`Select ${element.name}`} data-testid={`preview-element-${element.id}`}
    className={`layout-element ${guides ? 'layout-guides' : ''} ${selected && guides ? 'layout-selected' : ''}`}
    style={{ left: `${element.x}%`, top: `${element.y}%`, width: `${element.width}%`, height: `${element.height}%` }}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      event.preventDefault(); onSelect(element.id);
      const bounds = event.currentTarget.parentElement.getBoundingClientRect();
      drag.current = { clientX: event.clientX, clientY: event.clientY, x: element.x, y: element.y, bounds };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={(event) => {
      const start = drag.current;
      if (!start) return;
      onChange(element.id, { x: start.x + (event.clientX - start.clientX) / start.bounds.width * 100,
        y: start.y + (event.clientY - start.clientY) / start.bounds.height * 100 });
    }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(element.id); }
      const step = event.shiftKey ? 1 : .2;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (delta) { event.preventDefault(); onSelect(element.id); onChange(element.id, { x: element.x + delta[0], y: element.y + delta[1] }); }
    }}>
    <div ref={content} className="layout-element-content"><ElementContent element={element} qrMargin={qrMargin} /></div>
    {selected && guides && <span className="layout-selection-name">{element.name}</span>}
  </div>;
}

function Numeric({ label, value, onChange, min = 0, max = 100, disabled = false }) {
  return <label className="layout-number"><span>{label}</span><input type="number" min={min} max={max} step="0.1" value={Number(value.toFixed(2))}
    disabled={disabled} onChange={(event) => event.target.value !== '' && onChange(Number(event.target.value))} /></label>;
}

export default function PassLayoutDesigner({ kind, artwork, artworkFile, publishedTemplate, onPublished, onChooseFile, artworkName, problem, qrMargin }) {
  const [layout, setLayout] = useState(() => {
    try { return restorePreviewLayout(JSON.parse(localStorage.getItem(previewDraftKey(kind))), kind); }
    catch { return referencePreviewLayout(kind); }
  });
  const [selection, setSelection] = useState('declaration');
  const [guides, setGuides] = useState(true);
  const [showReference, setShowReference] = useState(false);
  const [status, setStatus] = useState('');
  const [overflows, setOverflows] = useState({});
  const [busy, run] = useAction();
  const touched = useRef(false);
  useEffect(() => {
    if (!publishedTemplate?.layout || touched.current) return;
    try {
      if (!localStorage.getItem(previewDraftKey(kind))) setLayout(restorePreviewLayout(publishedTemplate.layout, kind));
    } catch { setLayout(restorePreviewLayout(publishedTemplate.layout, kind)); }
  }, [publishedTemplate?.version, kind.key]);
  const stage = useRef(null);
  const [scale, setScale] = useState(.4);
  const overflowHandler = useRef((id, value) => setOverflows((previous) => previous[id] === value ? previous : { ...previous, [id]: value })).current;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / W));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  const selected = layout.elements.find((element) => element.id === selection) || layout.elements[0];
  const change = (id, patch) => { if (busy) return; touched.current = true; setLayout((previous) => updatePreviewElement(previous, id, patch)); setStatus('Unsaved layout changes'); };
  const overflowing = layout.elements.filter((element) => element.visible && overflows[element.id]);
  const publishErrors = publishLayoutErrors(layout);
  const publish = async () => {
    if (overflowing.length || publishErrors.length) return;
    const form = new FormData();
    form.append('layout', JSON.stringify(layout));
    form.append('expectedVersion', publishedTemplate?.version ?? '');
    if (artworkFile) form.append('artwork', artworkFile, artworkFile.name);
    const result = await run(() => api.upload(`festival-admin/passes/layout?kind=${encodeURIComponent(kind.key)}`, form), 'Pass layout and background published');
    if (result) {
      touched.current = false;
      try { localStorage.setItem(previewDraftKey(kind), JSON.stringify(layout)); } catch { /* publishing does not depend on browser storage */ }
      setStatus('Published. Updated apps receive this layout when the pass page opens, refreshes or resumes.');
      onPublished();
    }
  };
  const save = () => {
    try { localStorage.setItem(previewDraftKey(kind), JSON.stringify(layout)); setStatus('Preview layout saved in this browser.'); }
    catch { setStatus('Browser storage is full or unavailable. Download the layout to keep a copy.'); }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ category: kind.key, ...layout }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `${kind.key}-preview-layout.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="pass-layout-studio" aria-label="Independent pass preview designer">
    <div className="layout-studio-head">
      <div><h2>Pass layout designer <span className={`badge ${publishedTemplate?.layout && !touched.current && !artworkFile ? 'badge-good' : 'badge-warn'}`}>{publishedTemplate?.layout && !touched.current && !artworkFile ? 'Published layout available' : 'Draft layout'}</span></h2>
        <p className="muted">Drag any area or select it to edit. Every position and size is independent.</p></div>
      <div className="row"><button className="btn" disabled={busy} onClick={() => {
        if (touched.current && !confirmAction('Replace the unsaved layout with the image 3 preset?')) return;
        touched.current = true; setLayout(referencePreviewLayout(kind)); setSelection('declaration'); setStatus('Unsaved layout changes');
      }}>Match image 3</button><button className="btn" onClick={save}>Save preview draft</button>
        <button className="btn btn-primary" disabled={busy || overflowing.length > 0 || publishErrors.length > 0 || (!artworkFile && !publishedTemplate?.image_url)} onClick={publish}>{busy ? 'Publishing…' : 'Publish layout + background'}</button></div>
    </div>
    <div className="notice notice-info layout-scope-note">Publish sends this layout and its background together to the attendee app. Requires app version 1.2.3 or newer; older builds keep their fixed layout. Attendee fields use verified pass details. Photo and QR placeholders are always replaced by the real photo and entry QR.</div>
    <div className="layout-workspace">
      <Card className="layout-canvas-card">
        <div className="layout-canvas-toolbar"><label className="row"><input type="checkbox" checked={guides} onChange={(event) => setGuides(event.target.checked)} /> Show edit guides</label>
          <button className="btn btn-small" onClick={() => setShowReference(!showReference)}>{showReference ? 'Hide reference' : 'Show image 3'}</button></div>
        <div className="layout-canvas-pair">
          <div ref={stage} className="layout-stage" style={{ aspectRatio: `1 / ${PREVIEW_ASPECT}` }}>
            <div className="layout-canvas" style={{ width: W, height: H, transform: `scale(${scale})` }}>
              {artwork ? <img className="layout-artwork" src={artwork} alt="Preview background" draggable={false} /> : <div className="layout-empty-artwork" />}
              {layout.elements.map((element) => <CanvasElement key={element.id} element={element} qrMargin={qrMargin} selected={element.id === selection} guides={guides}
                onSelect={setSelection} onChange={change} onOverflow={overflowHandler} />)}
            </div>
          </div>
          {showReference && <img className="layout-target" src={`${import.meta.env.BASE_URL}pass-references/target.png`} alt="Image 3 target pass layout" />}
        </div>
        <p className="muted small">Sample attendee. Photo and QR boxes are placeholders. The reference preset uses the heading already printed on your background.</p>
        {publishedTemplate?.layout && <button className="btn" disabled={busy} onClick={() => {
          if (touched.current && !confirmAction('Discard this draft and load the published layout?')) return;
          touched.current = false; setLayout(restorePreviewLayout(publishedTemplate.layout, kind)); setStatus('Loaded the published layout.');
        }}>Load published layout</button>}
        <label className="layout-file-picker"><span className="btn">Choose preview background</span><input type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={(event) => { onChooseFile(event.target.files?.[0]); event.target.value = ''; }} /></label>
        {artworkName && <span className="muted small">{artworkName} · preview image stays in this tab</span>}
        {problem && <div className="notice notice-error">{problem}</div>}
        {publishErrors.length > 0 && <div className="notice notice-error">{publishErrors.join(' ')}</div>}
        {overflowing.length > 0 && <div role="status" className="notice notice-error">Text exceeds its box: {overflowing.map((element) => element.name).join(', ')}. Increase that box's height/width or reduce its text size. Other areas stay in place.</div>}
        {status && <p role="status" className="small">{status}</p>}
      </Card>
      <Card title="Edit selected area" className="layout-inspector">
        <Field label="Area"><select value={selected.id} onChange={(event) => setSelection(event.target.value)}>{layout.elements.map((element) => <option key={element.id} value={element.id}>{element.name}{element.visible ? '' : ' (hidden)'}</option>)}</select></Field>
        <label className="row"><input type="checkbox" checked={selected.visible} onChange={(event) => change(selected.id, { visible: event.target.checked })} /> Show {selected.name.toLowerCase()}</label>
        {selected.id === 'heading' && <p className="muted small">Leave hidden when your background already includes the pass heading.</p>}
        <div className="layout-coordinates">
          <Numeric label="Horizontal position (%)" value={selected.x} onChange={(x) => change(selected.id, { x })} />
          <Numeric label="Vertical position (%)" value={selected.y} onChange={(y) => change(selected.id, { y })} />
          <Numeric label="Width (%)" value={selected.width} min={2} onChange={(width) => change(selected.id, { width })} />
          <Numeric label="Height (%)" value={selected.height} min={1} disabled={selected.square} onChange={(height) => change(selected.id, { height })} />
        </div>
        {['photo', 'qr'].includes(selected.type) ? <>
          <label className="row"><input type="checkbox" checked={Boolean(selected.square)} onChange={(event) => change(selected.id, { square: event.target.checked })} /> Keep square</label>
          <label className="row">Placeholder colour <input type="color" value={selected.background} onChange={(event) => change(selected.id, { background: event.target.value })} /></label>
          {selected.type === 'qr' && <label className="row"><input type="checkbox" checked={selected.placeholder} onChange={(event) => change(selected.id, { placeholder: event.target.checked })} /> Show grey placeholder like reference</label>}
        </> : <>
          {['field', 'declaration'].includes(selected.type) && <Field label="Label"><input value={selected.label} maxLength={80} onChange={(event) => change(selected.id, { label: event.target.value })} /></Field>}
          <Field label={selected.type === 'declaration' ? 'Declaration text (one point per line)' : selected.type === 'field' ? 'Sample attendee text (preview only)' : 'Text'}><textarea rows={selected.type === 'declaration' ? 7 : 2} value={selected.text} maxLength={3000} onChange={(event) => change(selected.id, { text: event.target.value })} /></Field>
          <div className="layout-coordinates"><Numeric label="Text size (% of width)" value={selected.fontSize} min={.8} max={14} onChange={(fontSize) => change(selected.id, { fontSize })} />
            {['field', 'declaration'].includes(selected.type) && <Numeric label="Label size (% of width)" value={selected.labelSize} min={.8} max={10} onChange={(labelSize) => change(selected.id, { labelSize })} />}
            <Numeric label="Line spacing" value={selected.lineHeight} min={1} max={2} onChange={(lineHeight) => change(selected.id, { lineHeight })} />
          </div>
          <Field label="Font"><input value="Anton" readOnly /><span className="muted small">App version 1.2.4 and newer uses Anton for all text.</span></Field>
          <div className="row"><label className="row">Text colour <input type="color" value={selected.color} onChange={(event) => change(selected.id, { color: event.target.value })} /></label>
            <label className="row"><input type="checkbox" checked={selected.bold} onChange={(event) => change(selected.id, { bold: event.target.checked })} /> Bold</label></div>
          <Field label="Alignment"><select value={selected.align} onChange={(event) => change(selected.id, { align: event.target.value })}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></Field>
        </>}
        <p className="muted small">Arrow keys move the focused area. Shift + arrow moves it faster. Declaration text wraps across its own width; it is never shrunk automatically.</p>
        <button className="btn" onClick={download}>Download preview layout</button>
      </Card>
    </div>
  </section>;
}
