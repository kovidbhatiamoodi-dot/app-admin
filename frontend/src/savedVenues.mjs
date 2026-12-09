// The venues earlier events already use, for the event form's venue picker.
// One entry per venue name (case-insensitive); if events disagree on where it
// is, the coordinates most of them use win. Events still on the default pin
// (`defaultPin`, the campus centre a new form starts with) never had a real
// location set, so they are left out.
export function venuesFromEvents(events = [], defaultPin = null) {
  const byName = new Map();
  for (const event of events || []) {
    const name = String(event?.venue || "").trim();
    const lat = Number(event?.coords?.lat);
    const lng = Number(event?.coords?.lng);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat === 0 && lng === 0) continue;
    if (defaultPin && Math.abs(lat - defaultPin.lat) < 1e-9 && Math.abs(lng - defaultPin.lng) < 1e-9) continue;
    const key = name.toLowerCase();
    const venue = byName.get(key) || { name, uses: 0, spots: new Map() };
    venue.uses += 1;
    const spot = `${lat},${lng}`;
    venue.spots.set(spot, { lat, lng, count: (venue.spots.get(spot)?.count || 0) + 1 });
    byName.set(key, venue);
  }
  return [...byName.entries()]
    .map(([key, venue]) => {
      const best = [...venue.spots.values()].sort((a, b) => b.count - a.count)[0];
      return { id: `event:${key}`, name: venue.name, lat: best.lat, lng: best.lng, uses: venue.uses };
    })
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name));
}
