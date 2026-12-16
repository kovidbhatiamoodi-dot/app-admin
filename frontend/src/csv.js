// Minimal RFC 4180 CSV parser: quoted fields, escaped quotes, CRLF.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

// Turns the pass-upload CSV into rows for the backend. Header names are
// forgiving ("MI number", "mi_no", "Photo", "photo_url" …). Every row keeps its
// CSV line number so problems can be reported against the sheet itself.
// Empty or wrong values are left for the backend to report row by row.
// With `fixedDay` set (a per-kind upload) the sheet needs no day column.
export function passesFromCsv(text, passType = "day", fixedDay = false) {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 2) throw new Error("Add a header row and at least one person.");
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const col = (...names) => header.findIndex((h) => names.includes(h));
  const idx = {
    mi_no: col("mi_no", "mi_number", "mi", "mino", "mi_id"),
    full_name: col("full_name", "name", "attendee", "attendee_name"),
    photo_url: col("photo_url", "photo", "photo_link", "image", "image_url", "picture", "pic", "cloudinary_url", "url"),
    day: col("day", "festival_day", "pass_day"),
    gender: col("gender", "sex"),
    phone: col("phone", "phone_no", "phone_number", "mobile", "mobile_no", "contact"),
    college: col("college", "college_name", "institute", "institution"),
    email: col("email", "email_id", "e_mail", "mail"),
  };
  const required = passType === "accommodation" || fixedDay ? ["mi_no", "full_name", "photo_url"] : ["mi_no", "full_name", "photo_url", "day"];
  const missing = required.filter((k) => idx[k] < 0);
  if (missing.length) {
    const names = { mi_no: "MI number", full_name: "name", photo_url: "photo link", day: "day" };
    throw new Error(`Missing column(s): ${missing.map((k) => names[k]).join(", ")}. Found: ${rows[0].join(", ")}.`);
  }
  const details = ["gender", "phone", "college", "email"];
  // No hostel here: hostel and room come only from the room allotment CSV.
  const fields = [...required, ...details];
  return rows.slice(1).map((r, n) => ({
    line: n + 2,
    data: Object.fromEntries(fields.filter((k) => idx[k] >= 0).map((k) => [k, (r[idx[k]] || "").trim()])),
  }));
}

// Turns the room-allotment CSV (MI number, name, hostel, room) into rows for
// the backend, keeping each row's CSV line number for error reports.
export function roomsFromCsv(text) {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 2) throw new Error("Add a header row and at least one person.");
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const col = (...names) => header.findIndex((h) => names.includes(h));
  const idx = {
    mi_no: col("mi_no", "mi_number", "mi", "mino", "mi_id"),
    full_name: col("full_name", "name", "attendee", "attendee_name"),
    hostel: col("hostel", "hostel_no", "hostel_number", "hostel_name", "bhawan"),
    room: col("room", "room_no", "room_number", "roomno"),
  };
  const names = { mi_no: "MI number", hostel: "hostel", room: "room number" };
  const missing = ["mi_no", "hostel", "room"].filter((k) => idx[k] < 0);
  if (missing.length) {
    throw new Error(`Missing column(s): ${missing.map((k) => names[k]).join(", ")}. Found: ${rows[0].join(", ")}.`);
  }
  return rows.slice(1).map((r, n) => ({
    line: n + 2,
    data: Object.fromEntries(Object.keys(idx).filter((k) => idx[k] >= 0).map((k) => [k, (r[idx[k]] || "").trim()])),
  }));
}

// Internal accommodation list for the acco portal: email (required) plus
// optional MI number, name, gender, phone and college.
export function accoInviteesFromCsv(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("Add a header row and at least one person.");
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const col = (...names) => header.findIndex((h) => names.includes(h));
  const idx = {
    email: col("email", "email_id", "e_mail", "mail", "email_address"),
    mi_no: col("mi_no", "mi_number", "mi", "mino", "mi_id"),
    full_name: col("full_name", "name", "attendee", "attendee_name"),
    gender: col("gender", "sex"),
    phone: col("phone", "phone_no", "phone_number", "mobile", "mobile_no", "contact"),
    college: col("college", "college_name", "institute", "institution"),
  };
  if (idx.email < 0) throw new Error(`Missing column: email. Found: ${rows[0].join(", ")}.`);
  return rows.slice(1).map((r, n) => ({
    line: n + 2,
    data: Object.fromEntries(Object.entries(idx).filter(([, i]) => i >= 0).map(([k, i]) => [k, (r[i] || "").trim()])),
  }));
}

// "Import from day visitor": the sheet only names people — MI number and/or
// email, name optional. The backend takes the photo and details from their
// day visitor application.
export function dayVisitorRowsFromCsv(text) {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  if (rows.length < 2) throw new Error("Add a header row and at least one person.");
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const col = (...names) => header.findIndex((h) => names.includes(h));
  const idx = {
    mi_no: col("mi_no", "mi_number", "mi", "mino", "mi_id"),
    full_name: col("full_name", "name", "attendee", "attendee_name"),
    email: col("email", "email_id", "e_mail", "mail", "email_address"),
  };
  if (idx.mi_no < 0 && idx.email < 0) throw new Error(`Needs an MI number or email column. Found: ${rows[0].join(", ")}.`);
  return rows.slice(1).map((r, n) => ({
    line: n + 2,
    data: Object.fromEntries(Object.entries(idx).filter(([, i]) => i >= 0).map(([k, i]) => [k, (r[i] || "").trim()])),
  }));
}
