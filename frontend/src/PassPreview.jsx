import { useLayoutEffect, useRef, useState } from "react";
import { declarationPoints, passGeometry } from "./passDesign.js";

// Flutter uses FittedBox(scaleDown) for headings, values and declarations.
function Fit({ children, width, height, align = "left", onMeasure }) {
  const ref = useRef(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (!active || !ref.current) return;
      const naturalHeight = ref.current.scrollHeight;
      const nextScale = Math.min(1, width / Math.max(1, ref.current.scrollWidth), height / Math.max(1, naturalHeight));
      setScale(nextScale);
      onMeasure?.({ scale: nextScale, naturalHeight, availableHeight: height });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    measure();
    document.fonts?.ready.then(measure);
    return () => { active = false; observer.disconnect(); };
  }, [children, width, height, onMeasure]);
  return <div style={{ width, height, position: "relative", overflow: "hidden" }}>
    <div ref={ref} style={{ position: "absolute", width: "max-content", left: align === "center" ? "50%" : 0,
      top: align === "center" ? "50%" : 0, transformOrigin: align === "center" ? "center" : "top left",
      transform: `${align === "center" ? "translate(-50%, -50%) " : ""}scale(${scale})` }}>{children}</div>
  </div>;
}

const QR = "111111101100000101101110101101110101100000101111111101000000000110101011010110101001101011100010110100101";

export default function PassPreview({ artwork, design, declaration, note, kind, onDeclarationMeasure }) {
  const g = passGeometry(design);
  const { w, h, rowTop, photoW, photoH, qrW, columnW, columnX, photoTop, qrTop, detailsX, detailsW } = g;
  const fieldGap = .025 * w;
  const points = declarationPoints(design.declaration, declaration);
  const label = (text) => <div style={{ fontSize: .032 * w, fontWeight: 800, letterSpacing: .5, lineHeight: 1.1 }}>{text}</div>;
  const field = (name, text, width, size, display = true) => <div style={{ width, marginBottom: fieldGap }}>
    {label(name)}
    <Fit width={width} height={size * w * 1.05}><div style={{ fontFamily: display ? "PassDisplay" : "PassPoppins", fontSize: size * w, lineHeight: 1.05, fontWeight: 700, whiteSpace: "nowrap" }}>{text}</div></Fit>
  </div>;
  return <div role="img" aria-label={`Sample ${kind.name} pass; approximate installed-app layout`} style={{ position: "relative", width: w, height: h,
    borderRadius: .03 * w, overflow: "hidden", background: "linear-gradient(#f8ee92, #f7a51e 62%, #f2640f)",
    color: design.textColor, fontFamily: "PassPoppins, sans-serif", flex: "none", boxShadow: "0 12px 30px rgb(0 0 0 / .2)" }}>
    {artwork && <img src={artwork} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />}
    {!design.headingInArtwork && <div style={{ position: "absolute", left: .06 * w, top: design.topSpace / 100 * h }}>
      <Fit width={.88 * w} height={.09 * w} align="center"><div style={{ fontFamily: "PassDisplay", fontSize: (kind.passType === "accommodation" ? .085 : .075) * w,
        fontWeight: 700, lineHeight: 1, whiteSpace: "pre", textAlign: "center" }}>{design.title}</div></Fit>
    </div>}
    <div style={{ position: "absolute", left: detailsX, top: rowTop, width: detailsW }}>
      {field("MI NUMBER", "MI-ABC-XXXX", detailsW, .075)}
      {field("NAME", "YOG SONAWANE", detailsW, .075)}
      <div style={{ display: "flex" }}>{field("GENDER", "MALE", detailsW / 3, .05)}{field("PHONE", "9999999999", detailsW * 2 / 3, .05)}</div>
      {field("COLLEGE", "IIT BOMBAY", detailsW, .05)}
      {field("EMAIL", "yogsonawane@moodi.org", detailsW, .04, false)}
    </div>
    <div style={{ position: "absolute", left: columnX + (columnW - photoW) / 2, top: photoTop, width: photoW, height: photoH,
      background: "#dadada", borderRadius: .012 * w, display: "grid", placeItems: "center", fontSize: 10, color: "#555" }}>PHOTO</div>
    <div style={{ position: "absolute", left: columnX + (columnW - qrW) / 2, top: qrTop, width: qrW, height: qrW,
      background: "#fff", padding: .025 * w, boxSizing: "border-box", display: "grid", gridTemplateColumns: "repeat(9, 1fr)" }}>
      {QR.slice(0, 81).split("").map((c, i) => <i key={i} style={{ background: c === "1" ? "#111" : "transparent" }} />)}
    </div>
    <div data-testid="pass-declaration" style={{ position: "absolute", top: g.declarationTop, left: .06 * w }}>
      <Fit width={.88 * w} height={g.declarationHeight} onMeasure={onDeclarationMeasure}>
        <div style={{ width: .88 * w }}>
          <div style={{ fontSize: .045 * w, fontWeight: 800, textDecoration: "underline", marginBottom: .015 * w }}>DECLARATION:</div>
          {points.map((point, i) => <div key={i} style={{ display: "flex", fontSize: .026 * w, fontWeight: 600, lineHeight: 1.25, marginBottom: .01 * w }}>
            <span style={{ width: .045 * w, flex: "none" }}>{i + 1}.</span><span>{point}</span>
          </div>)}
          {note && <div style={{ fontSize: .018 * w, fontWeight: 600, textAlign: "center", marginTop: .01 * w }}>{note.toUpperCase()}</div>}
        </div>
      </Fit>
    </div>
  </div>;
}
