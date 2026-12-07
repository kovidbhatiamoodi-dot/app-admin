import { api } from "./api.js";
import { useLoad } from "./ui.jsx";

// Pass categories (Day 1, Day 3, External accommodation, …) live in the
// backend and are added, edited and deleted on the Pass categories page.
// Every pass page reads them from there; nothing here is fixed.
export const useCategories = () => useLoad(() => api.get("festival-admin/passes/categories"));

export const TYPE_LABELS = { day: "Entry pass", accommodation: "Accommodation pass" };

export const WINDOW_LABELS = { not_started: "Not started", active: "Live", ended: "Ended" };
export const WINDOW_TONES = { not_started: "warn", active: "good", ended: "bad" };

const PHOTO = "https://res.cloudinary.com/your-cloud/image/upload/asha.jpg";
export const csvExample = () =>
  `mi_no,name,photo_url,gender,phone,college,email\nMI-12345,Asha Rao,${PHOTO},Female,9999999999,IIT Bombay,asha@example.com`;
export const uploadHint = (c) =>
  `Columns: MI number, name, photo link. Optional: gender, phone, college, email (blank ones show the attendee's app profile details). No day column: everyone in this sheet gets a "${c.name}" pass labelled "${c.label}".` +
  (c.passType === "accommodation" ? " Hostel and room go in the room allotment upload." : "");

// Validity times are entered and shown in IST, whatever the browser's zone.
const IST_MS = 330 * 60 * 1000;
export const toIstInput = (iso) => (iso ? new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16) : "");
export const fromIstInput = (value) => (value ? new Date(`${value}:00+05:30`).toISOString() : "");
export const fmtIst = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST" : "—";
export const validity = (c) =>
  !c.validFrom && !c.validUntil ? "Always" : `${c.validFrom ? fmtIst(c.validFrom) : "Now"} → ${c.validUntil ? fmtIst(c.validUntil) : "no end"}`;
