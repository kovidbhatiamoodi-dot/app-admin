// Names the festival team actually types for campus venues, keyed by the
// place's name in campus-places.json. Kept apart from that file because
// `npm run sync:campus-places` rewrites it from the map.
export const VENUE_ALIASES = {
  "PC Saxena Auditorium LT": ["LT PCSA", "PCSA", "PC Saxena", "LT"],
  "Convocation Hall": ["Convo"],
  "SOM": ["SJMSOM", "SJM SOM", "School of Management"],
  "Lecture Hall Complex 3": ["LHC", "LC"],
  "Nandan Nilekani Main Building": ["Main Building", "MB"],
  "Gymkhana Ground": ["Gymkhana Grounds", "Gym Ground"],
  "Lakeside Community Hall": ["LCH"],
  "Hillside Community Hall": ["HCH"],
};

export const withAliases = (places) => places.map((place) =>
  VENUE_ALIASES[place.name] ? { ...place, aliases: VENUE_ALIASES[place.name] } : place);
