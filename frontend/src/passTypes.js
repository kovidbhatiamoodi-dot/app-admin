// Display copy for the two kinds of Mood Indigo pass.
export const PASS_TYPES = {
  day: {
    key: "day",
    name: "Entry passes",
    single: "day pass",
    badge: "ENTRY PASS",
    validity: "Day 1",
    who: "Day visitors, Indigo Art Project and Influencer passes. Each category has its own upload and design.",
    uploadHint: "Columns: MI number, name, photo link, day (Day 1 to Day 4). One row per person per day.",
    example: "mi_no,name,photo_url,day\nMI-12345,Asha Rao,https://res.cloudinary.com/your-cloud/image/upload/asha.jpg,Day 1",
  },
  accommodation: {
    key: "accommodation",
    name: "Accommodation passes",
    single: "accommodation pass",
    badge: "ACCOMMODATION PASS",
    validity: "All festival days",
    who: "Attendees who booked accommodation get one pass valid for every festival day.",
    uploadHint: "Columns: MI number, name, photo link. No day column: the pass covers every day.",
    example: "mi_no,name,photo_url\nMI-12345,Asha Rao,https://res.cloudinary.com/your-cloud/image/upload/asha.jpg",
  },
};

// Each pass kind has its own background artwork, design and CSV.
const DETAIL_COLUMNS = "Optional: gender, phone, college, email (blank ones show the attendee's app profile details).";
const PHOTO = "https://res.cloudinary.com/your-cloud/image/upload/asha.jpg";
const dayKind = (n) => ({
  key: `day-${n}`,
  passType: "day",
  tab: `Day ${n}`,
  name: `Day ${n} passes`,
  single: `Day ${n} pass`,
  uploadHint: `Columns: MI number, name, photo link. ${DETAIL_COLUMNS} No day column: everyone in this sheet gets a Day ${n} pass.`,
  example: `mi_no,name,photo_url,gender,phone,college,email\nMI-12345,Asha Rao,${PHOTO},Female,9999999999,IIT Bombay,asha@example.com`,
});
const accoKind = (type, label) => ({
  key: `acco-${type}`,
  passType: "accommodation",
  tab: `${label} acco`,
  name: `${label} accommodation passes`,
  single: `${label.toLowerCase()} accommodation pass`,
  uploadHint: `Columns: MI number, name, photo link. ${DETAIL_COLUMNS} One pass per person, valid on every festival day. Hostel and room go in the room allotment upload.`,
  example: `mi_no,name,photo_url,gender,phone,college,email\nMI-12345,Asha Rao,${PHOTO},Female,9999999999,IIT Bombay,asha@example.com`,
});
const specialKind = (key, tab, label) => ({
  key, passType: "day", tab, name: `${label} passes`, single: `${label} pass`,
  uploadHint: `Columns: MI number, name, photo link. ${DETAIL_COLUMNS} No day column: this sheet issues a separate ${label} pass.`,
  example: `mi_no,name,photo_url,gender,phone,college,email\nMI-12345,Asha Rao,${PHOTO},Female,9999999999,IIT Bombay,asha@example.com`,
});
export const PASS_KINDS = Object.fromEntries(
  [dayKind(1), dayKind(2), dayKind(3), dayKind(4), accoKind("external", "External"), accoKind("internal", "Internal"), specialKind("iap", "IAP", "Indigo Art Project"), specialKind("influencer", "Influencer", "Influencer")].map((k) => [k.key, k]),
);
export const KIND_TABS = Object.values(PASS_KINDS).map((k) => ({ value: k.key, label: k.tab }));
