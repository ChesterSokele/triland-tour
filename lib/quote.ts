import { en } from "./i18n/en";
import { TOURS, type TourId } from "./tours";

// Shared by the quote form and the /api/quote route, so both apply the same rules and write the same email.

export type QuoteRequest = {
  tour: TourId;
  /** One flag per itinerary day: true if the guest kept it. */
  selected: boolean[];
  name: string;
  email: string;
  guests: number;
  dates: string;
  notes: string;
};

export const QUOTE_LIMITS = { name: 100, email: 200, dates: 100, notes: 3000 } as const;

export const isEmail = (value: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value);

/** Checks untrusted input. Returns a clean request, or null if anything is wrong. */
export function parseQuote(input: unknown): QuoteRequest | null {
  if (typeof input !== "object" || input === null) return null;
  const { tour, selected, name, email, guests, dates, notes } = input as Record<string, unknown>;

  if (typeof tour !== "string" || !Object.hasOwn(TOURS, tour)) return null;
  const def = TOURS[tour as TourId];

  if (!Array.isArray(selected) || selected.length !== def.days.length) return null;
  if (!selected.every((v) => typeof v === "boolean")) return null;
  if (def.locked.some((day) => !selected[day - 1]) || !selected.includes(true)) return null;

  if (typeof guests !== "number" || !Number.isInteger(guests)) return null;
  if (guests < def.guests.min || guests > (def.guests.max ?? 1000)) return null;

  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim().length <= max ? v.trim() : null);
  const cleanName = text(name, QUOTE_LIMITS.name);
  const cleanEmail = text(email, QUOTE_LIMITS.email);
  const cleanDates = text(dates, QUOTE_LIMITS.dates);
  const cleanNotes = text(notes, QUOTE_LIMITS.notes);
  if (!cleanName || !cleanEmail || !isEmail(cleanEmail) || cleanDates === null || cleanNotes === null) return null;

  return {
    tour: tour as TourId,
    selected,
    name: cleanName,
    email: cleanEmail,
    guests,
    dates: cleanDates,
    notes: cleanNotes,
  };
}

/** The email is always written in English for the Tri-land Tours team, whatever language the page is in. */
export function buildQuoteEmail(q: QuoteRequest) {
  const journey = en.journeys[q.tour];
  const lines = journey.itinerary.map((d, i) => ({ ...d, kept: q.selected[i] }));
  const kept = lines.filter((d) => d.kept);
  const isFull = kept.length === lines.length;

  const text = [
    `Journey: ${journey.title}`,
    `Guests: ${q.guests}`,
    `Preferred dates: ${q.dates || "Not specified"}`,
    `Itinerary: ${isFull ? `Full itinerary (${lines.length} days)` : `Custom itinerary (${kept.length} of ${lines.length} days)`}`,
    "",
    ...kept.map((d) => `Day ${d.day}${d.stay ? `: ${d.stay}` : ""}`),
    ...(isFull ? [] : ["", `Removed: ${lines.filter((d) => !d.kept).map((d) => `Day ${d.day}`).join(", ")}`]),
    "",
    q.notes ? `Notes: ${q.notes}` : "",
    "",
    `Name: ${q.name}`,
    `Email: ${q.email}`,
  ].join("\n");

  return { subject: en.tourPage.mailSubject.replace("{tour}", journey.title), text };
}
