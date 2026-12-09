import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPlaceSearch } from "../src/placeSearch.mjs";
import { VENUE_ALIASES, withAliases } from "../src/data/venue-aliases.mjs";
import { venuesFromEvents } from "../src/savedVenues.mjs";

const places = JSON.parse(readFileSync(new URL("../src/data/campus-places.json", import.meta.url), "utf8"));
const search = createPlaceSearch(withAliases(places));

test("every alias points at a place that exists on the map", () => {
  const names = new Set(places.map((p) => p.name));
  for (const name of Object.keys(VENUE_ALIASES)) assert.ok(names.has(name), name);
});

test("festival shorthand finds the venue first", () => {
  assert.equal(search("LT PCSA")[0].name, "PC Saxena Auditorium LT");
  assert.equal(search("pcsa")[0].name, "PC Saxena Auditorium LT");
  assert.equal(search("convo")[0].name, "Convocation Hall");
  assert.equal(search("sjmsom")[0].name, "SOM");
  assert.equal(search("LHC")[0].name, "Lecture Hall Complex 3");
  assert.equal(search("main building")[0].name, "Nandan Nilekani Main Building");
});

test("venues from events: one per name, most-used spot, most-used first", () => {
  const pin = { lat: 19.1334, lng: 72.9133 };
  const e = (venue, lat, lng) => ({ venue, coords: { lat, lng } });
  const venues = venuesFromEvents([
    e("OAT", 19.13, 72.91), e("oat ", 19.13, 72.91), e("OAT", 19.2, 72.95),
    e("Convo", 19.132, 72.915),
    e("Somewhere", pin.lat, pin.lng), // default pin, never located
    e("", 19.1, 72.9), e("No coords"), e("Zero", 0, 0),
  ], pin);
  assert.deepEqual(venues.map((v) => [v.name, v.uses, v.lat, v.lng]), [
    ["OAT", 3, 19.13, 72.91],
    ["Convo", 1, 19.132, 72.915],
  ]);
  assert.ok(venues.every((v) => v.id.startsWith("event:")));
  assert.equal(createPlaceSearch(venues)("oat")[0].name, "OAT");
  assert.deepEqual(venuesFromEvents(undefined), []);
});
