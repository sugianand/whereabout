const DAY_AND_MONTH: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" };

/**
 * A puzzle day ("2026-12-17") as people say it: "December 17", or whichever parts `parts` names.
 * Puzzle days are UTC days, so they are written as one wherever the player is: read in local time,
 * a day would say the one before it anywhere west of Greenwich.
 */
export function dayWords(day: string, parts: Intl.DateTimeFormatOptions = DAY_AND_MONTH): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...parts, timeZone: "UTC" });
}

/** The same day where a line is short of room, as in a game's header: "Dec 17". */
export function shortDay(day: string): string {
  return dayWords(day, { month: "short", day: "numeric" });
}
