import type { Metadata } from "next";
import Link from "next/link";

import ContinentChart from "@/components/ContinentChart";
import GamesMenu from "@/components/GamesMenu";
import GuessGallery from "@/components/GuessGallery";
import atlasData from "@/data/atlas.json";
import catalog from "@/data/photos.json";
import sceneGateData from "@/data/scene_gate.json";
import {
  POCKET_SYSTEM,
  calibrationNote,
  clueHeadNote,
  pocketClueHeadNote,
  geocellNote,
  retrievalNote,
  systemLabel,
} from "@/lib/atlas";
import { byContinent, extremes, scoreGuesses } from "@/lib/atlasReport";
import { gameRecords } from "@/lib/game/deck";
import { MIN_BAND_PHOTOS, bandLabel, surenessBands } from "@/lib/game/sureness";
import type { AtlasData, AtlasSystemResult, CatalogPhoto } from "@/lib/game/types";
import { gateStrength, listPhrase } from "@/lib/sceneGate";

export const metadata: Metadata = {
  title: "How Atlas guesses — Whereabout",
  description:
    "Atlas, the AI you play against in Whereabout, narrows the planet down to one city in three steps. Here is how, and how often it gets it right.",
};

const atlas = atlasData as AtlasData;
const REPO = "https://github.com/sugianand/whereabout";

// Computed at build time from the files the game ships, with the game's own scoring.
const scored = scoreGuesses(catalog as CatalogPhoto[], atlas);
const continents = byContinent(scored);
const { best, worst } = extremes(scored, 3);
const saliency = atlas.evaluation?.saliency;
const retrieval = atlas.evaluation?.retrieval;
const calibration = atlas.evaluation?.calibration;
const geocellHead = atlas.evaluation?.geocellHead;
const clueHeads = atlas.evaluation?.clueHeads ?? [];
const pocketClueHeads = atlas.evaluation?.pocketClueHeads ?? [];
const sureness = surenessBands(gameRecords(catalog as CatalogPhoto[], atlas)).filter(
  (b) => b.n > 0,
);
const surenessTotal = sureness.reduce((sum, b) => sum + b.n, 0);
const pctWhole = (x: number) => `${Math.round(x * 100)}%`;

type GateReason = "people" | "indoor" | "text" | "not_photo" | "close_up";
type SceneGate = {
  catalog: { n: number; passed: number };
  rejects: Partial<Record<GateReason, { n: number; caught: number; caught_for_label: number }>>;
  examples: {
    reason: GateReason;
    title: string;
    imageUrl: string;
    credit: { author: string; license: string; sourceUrl: string };
  }[];
};
const gate = sceneGateData as SceneGate;
const GATE_REASONS: { key: GateReason; label: string; short: string }[] = [
  { key: "people", label: "People in the shot", short: "people" },
  { key: "text", label: "Text that names the place", short: "text" },
  { key: "indoor", label: "Indoor scenes", short: "indoor scenes" },
  { key: "not_photo", label: "Not a photo (maps, art, screenshots)", short: "non-photos" },
  { key: "close_up", label: "Close-ups of animals and plants", short: "close-ups" },
];
const gateShort = (keys: GateReason[]) =>
  listPhrase(keys.map((k) => GATE_REASONS.find((g) => g.key === k)?.short ?? k));
const gateStrong = gateStrength(
  gate.rejects,
  GATE_REASONS.map((g) => g.key),
);

/** The sections after the three steps, in page order. Some need a run's data to be there at all. */
const SECTIONS = {
  "where-it-looks": { title: "Where Atlas looks", shown: true },
  results: { title: "How often it gets it right", shown: true },
  sureness: { title: "How sure it is", shown: surenessTotal > 0 },
  struggles: { title: "Where Atlas struggles", shown: scored.length > 0 },
  best: { title: "Its best guesses", shown: scored.length > 0 },
  worst: { title: "And its worst", shown: scored.length > 0 },
  "choosing-photos": { title: "Choosing the photos", shown: true },
  caveats: { title: "Read these numbers carefully", shown: true },
};
type SectionId = keyof typeof SECTIONS;

function SectionHeading({ id }: { id: SectionId }) {
  return (
    <h2 id={id} className="mt-16 scroll-mt-6 font-sign text-4xl font-bold">
      {SECTIONS[id].title}
    </h2>
  );
}

/** The page's sections, each a tap away: on a phone it runs to some 17 screens. */
function OnThisPage() {
  const ids = (Object.keys(SECTIONS) as SectionId[]).filter((id) => SECTIONS[id].shown);
  return (
    <nav aria-labelledby="on-this-page" className="mt-8">
      <p id="on-this-page" className="text-sm text-chalk-dim">
        On this page
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {ids.map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="flex min-h-11 items-center rounded-full border border-chalk/30 px-4 font-semibold text-chalk-dim transition hover:border-chalk/60 hover:text-chalk"
            >
              {SECTIONS[id].title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const pct = (x: number | null | undefined) =>
  x === null || x === undefined ? "–" : `${(x * 100).toFixed(1)}%`;
const km = (x: number) => `${Math.round(x).toLocaleString("en-US")} km`;

function ResultsTable({ systems }: { systems: AtlasSystemResult[] }) {
  return (
    // Wider than a phone: it scrolls sideways, so it takes focus for the arrow keys to scroll it.
    <div
      role="region"
      aria-label="Results table"
      tabIndex={0}
      className="mt-6 overflow-x-auto rounded-xl border border-graticule/70"
    >
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">
          How close each system got, on the same {atlas.evaluation?.n} photos
        </caption>
        <thead className="bg-ocean-deep text-chalk-dim">
          <tr>
            <th scope="col" className="px-4 py-3 font-normal">
              System
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Within 25 km
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Within 750 km
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Right country
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Median error
            </th>
            <th scope="col" className="px-4 py-3 text-right font-normal">
              Average points
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-graticule/50">
          {systems.map((s) => (
            <tr key={s.name} className={s.playsInGame ? "bg-sonar/10" : undefined}>
              <th scope="row" className="px-4 py-3 font-normal">
                <span className={s.playsInGame ? "text-sonar" : undefined}>
                  {systemLabel(s.name)}
                </span>
                {s.playsInGame && (
                  <span className="block text-xs text-chalk-dim">The Atlas you play against</span>
                )}
                {s.name === POCKET_SYSTEM && (
                  <span className="block text-xs text-chalk-dim">
                    Pocket Atlas, which runs in your browser
                  </span>
                )}
              </th>
              <td className="tabular px-4 py-3 text-right">{pct(s.accuracy_at_km["25"])}</td>
              <td className="tabular px-4 py-3 text-right">{pct(s.accuracy_at_km["750"])}</td>
              <td className="tabular px-4 py-3 text-right">{pct(s.country_accuracy)}</td>
              <td className="tabular px-4 py-3 text-right">
                {km(s.median_km)}
                {s.median_km_ci95?.length === 2 && (
                  <span className="block text-xs text-chalk-dim">
                    {km(s.median_km_ci95[0])} to {km(s.median_km_ci95[1])}
                  </span>
                )}
              </td>
              <td className="tabular px-4 py-3 text-right">
                {Math.round(s.mean_score).toLocaleString("en-US")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AtlasPage() {
  const systems = atlas.evaluation?.systems ?? [];
  const generated = atlas.generatedAt
    ? new Date(atlas.generatedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 pb-20 pt-10 md:pt-16">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="font-sign text-3xl font-extrabold tracking-tight">
          Whereabout
        </Link>
        <GamesMenu screen="atlas" streakHref="/streak" />
      </div>

      <h1 className="mt-12 font-sign text-6xl font-extrabold leading-none tracking-tight sm:text-7xl">
        How Atlas guesses
      </h1>
      <p className="mt-6 max-w-2xl text-lg text-chalk-dim">
        Atlas is the AI you play against. Nobody has told it where any of these photos were taken.
        It reads each one with CLIP, a model trained to match pictures with descriptions, and
        narrows the whole planet down to one city in three steps.
      </p>

      <OnThisPage />

      <ol className="mt-12 space-y-10">
        <li className="grid grid-cols-[2.5rem_1fr] gap-x-4">
          <span className="font-sign text-4xl font-bold text-sonar">1</span>
          <div>
            <h2 className="font-sign text-3xl font-bold">Read the photo</h2>
            <p className="mt-2 text-chalk-dim">
              CLIP turns the photo into a long list of numbers that captures what is in it: the
              light, the plants, the roofs, the road markings. Descriptions in words get turned into
              numbers the same way, so a photo and a sentence can be compared directly.
            </p>
          </div>
        </li>
        <li className="grid grid-cols-[2.5rem_1fr] gap-x-4">
          <span className="font-sign text-4xl font-bold text-sonar">2</span>
          <div>
            <h2 className="font-sign text-3xl font-bold">Pick a country</h2>
            <p className="mt-2 text-chalk-dim">
              Atlas compares the photo with sentences like &ldquo;a photo taken in Peru&rdquo; for
              every country, in three phrasings averaged together, and turns the matches into
              probabilities that add up to 100%.
            </p>
          </div>
        </li>
        <li className="grid grid-cols-[2.5rem_1fr] gap-x-4">
          <span className="font-sign text-4xl font-bold text-sonar">3</span>
          <div>
            <h2 className="font-sign text-3xl font-bold">Pick a city</h2>
            <p className="mt-2 text-chalk-dim">
              In its three most likely countries, Atlas compares the photo with &ldquo;a photo taken
              in Cusco, Peru&rdquo; for each country&apos;s 40 largest cities. Its guess is the city
              with the highest chance overall: how likely the country is, times how likely the city
              is within it.
            </p>
          </div>
        </li>
      </ol>

      <p className="mt-10 text-chalk-dim">
        The clues you see after each round, like &ldquo;Snow and ice&rdquo; or &ldquo;No
        buildings&rdquo;, come from the same trick: Atlas compares the photo with a few descriptions
        of the scene and only shows a clue when one clearly wins.
      </p>
      {clueHeads.length > 0 && (
        <div data-testid="clue-heads">
          <p className="mt-4 text-chalk-dim">
            Some clues can also be learned. Every reference photo is labelled from maps by where it
            was taken, its climate and the side of the road, and a small classifier on top of CLIP
            learns to read that from the picture. Each one is tested on game photos from parts of
            the world it never trained on.
          </p>
          {clueHeads.map((h) => (
            <p key={h.concept} className="mt-4 text-chalk-dim">
              {clueHeadNote(h)}
            </p>
          ))}
        </div>
      )}
      {pocketClueHeads.length > 0 && (
        <div data-testid="pocket-clue-heads">
          {pocketClueHeads.map((h) => (
            <p key={h.concept} className="mt-4 text-chalk-dim">
              {pocketClueHeadNote(h)}
            </p>
          ))}
        </div>
      )}

      <SectionHeading id="where-it-looks" />
      <p className="mt-4 text-chalk-dim">
        CLIP only ever sees a square from the middle of each photo. To find out which parts of that
        square Atlas relies on, it is split into a {saliency?.grid ?? 7}×{saliency?.grid ?? 7} grid
        and Atlas guesses again with one cell greyed out at a time. Where hiding a cell makes Atlas
        much less sure of its country, that cell glows. It takes about fifty extra looks per photo,
        so it runs once, offline, alongside the guesses.
      </p>
      {saliency ? (
        <p className="mt-4 text-chalk-dim">
          A glowing map is only worth something if it is true, so it is tested. Hiding the{" "}
          {saliency.k} cells that glow brightest cut Atlas&apos;s confidence in its country by{" "}
          <strong className="text-sonar">{pctWhole(saliency.mean_top_k_drop)}</strong> on average;
          hiding {saliency.k} random cells cut it by{" "}
          <strong className="text-chalk">{pctWhole(saliency.mean_random_k_drop)}</strong>. The
          bright cells mattered more on {pctWhole(saliency.share_top_worse)} of the {saliency.n}{" "}
          photos.
        </p>
      ) : (
        <p className="mt-4 text-chalk-dim">
          The maps, and a test of whether they are faithful, appear after Atlas&apos;s next run.
        </p>
      )}

      <SectionHeading id="results" />
      {systems.length > 0 ? (
        <>
          <p className="mt-4 text-chalk-dim">
            Every system below played the same {atlas.evaluation?.n} photos
            {generated ? `, in a run on ${generated}` : ""}. Two models were compared, each with and
            without the city step, against two simple baselines. The most accurate one became the
            Atlas in the game.
          </p>
          <ResultsTable systems={systems} />
          <p className="mt-3 text-sm text-chalk-dim">
            Median error has a 95% confidence interval under it. Average points use the game&apos;s
            scoring, where a perfect guess is worth 5,000.
          </p>
          {retrieval && (
            <p className="mt-4 text-chalk-dim" data-testid="retrieval-note">
              {retrievalNote(retrieval)}
            </p>
          )}
          {geocellHead && (
            <p className="mt-4 text-chalk-dim" data-testid="geocell-note">
              {geocellNote(geocellHead)}
            </p>
          )}
        </>
      ) : (
        <p className="mt-4 text-chalk-dim">
          The results table appears here after Atlas&apos;s next run. Until then, the full results
          are in{" "}
          <a
            className="underline underline-offset-2"
            href={`${REPO}/blob/main/eval/results/atlas-v0.md`}
          >
            the repository
          </a>
          .
        </p>
      )}

      {surenessTotal > 0 && (
        <section aria-labelledby="sureness">
          <SectionHeading id="sureness" />
          <p className="mt-4 text-chalk-dim">
            Every reveal says how sure Atlas was of the country. Here is what those numbers have
            been worth on the {surenessTotal} photos in the game: of all the photos where Atlas was
            that sure, how many were really taken in the country it put first. The reveal quotes the
            line for a photo&apos;s band once it holds at least {MIN_BAND_PHOTOS} photos.
          </p>
          <table className="mt-6 w-full text-left tabular" data-testid="sureness-table">
            <caption className="sr-only">
              How often Atlas named the right country at each level of confidence
            </caption>
            <thead className="text-sm text-chalk-dim">
              <tr>
                <th scope="col" className="py-2 font-normal">
                  Atlas said
                </th>
                <th scope="col" className="py-2 text-right font-normal">
                  Photos
                </th>
                <th scope="col" className="py-2 text-right font-normal">
                  Right country
                </th>
              </tr>
            </thead>
            <tbody>
              {sureness.map((b) => (
                <tr key={b.lo} className="border-t border-graticule/60">
                  <th scope="row" className="py-2 font-normal">
                    {bandLabel(b)} sure
                  </th>
                  <td className="py-2 text-right">{b.n}</td>
                  <td className="py-2 text-right">
                    {b.right} <span className="text-chalk-dim">({pctWhole(b.right / b.n)})</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {calibration && (
            <p className="mt-4 text-chalk-dim" data-testid="calibration-note">
              {calibrationNote(calibration)}
            </p>
          )}
        </section>
      )}

      {scored.length > 0 && (
        <>
          <SectionHeading id="struggles" />
          <p className="mt-4 text-chalk-dim">
            Atlas&apos;s median error on the game&apos;s {scored.length} photos, split by the
            continent each photo was really taken on. Some continents have only a handful of photos,
            so treat the small groups as hints, not verdicts.
          </p>
          {continents.length > 1 && (
            <p className="mt-4 text-xl">
              Atlas is closest in <strong>{continents[0].continent}</strong> (
              {km(continents[0].medianKm)}) and furthest off in{" "}
              <strong>{continents[continents.length - 1].continent}</strong> (
              {km(continents[continents.length - 1].medianKm)}).
            </p>
          )}
          <ContinentChart rows={continents} />

          <SectionHeading id="best" />
          <GuessGallery rows={best} label="Atlas's closest guesses" />

          <SectionHeading id="worst" />
          <p className="mt-4 text-chalk-dim">
            These are the clearest view of what a zero-shot model gets wrong, and the first thing a
            trained Atlas has to fix.
          </p>
          <GuessGallery rows={worst} label="Atlas's furthest guesses" />
        </>
      )}

      <SectionHeading id="choosing-photos" />
      <p className="mt-4 text-chalk-dim">
        A good round needs an outdoor photo of a place, with no faces and no sign that simply names
        the town. To grow the game past hand-picked photos, CLIP screens each candidate first: it
        scores how much a picture looks like people, an interior, readable text, not-a-photo at all
        or a close-up of an animal or plant (nothing to locate), and turns it away if any score is
        too high. The bar is set so the hand-reviewed game photos get through ({gate.catalog.passed}{" "}
        of {gate.catalog.n} do), then tested on images that should be turned away.
      </p>
      <div
        role="region"
        aria-label="Photo screen table"
        tabIndex={0}
        className="mt-6 overflow-x-auto rounded-xl border border-graticule/70"
      >
        <table className="w-full text-left text-sm">
          <caption className="sr-only">How many unwanted images the photo screen catches</caption>
          <thead className="bg-ocean-deep text-chalk-dim">
            <tr>
              <th scope="col" className="px-4 py-3 font-normal">
                Should be turned away for
              </th>
              <th scope="col" className="px-4 py-3 text-right font-normal">
                Caught for that reason
              </th>
              <th scope="col" className="px-4 py-3 text-right font-normal">
                Caught for any reason
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-graticule/50">
            {GATE_REASONS.map(({ key, label }) => {
              const r = gate.rejects[key];
              if (!r) return null; // a new reason, not yet calibrated by CI
              return (
                <tr key={key}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    {label}
                  </th>
                  <td className="tabular px-4 py-3 text-right">
                    {r.caught_for_label} of {r.n}
                  </td>
                  <td className="tabular px-4 py-3 text-right">
                    {r.caught} of {r.n}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-chalk-dim">
        The test images come from Wikimedia Commons categories, not from a person checking each one,
        so a few may be labelled wrong.
        {gateStrong.strong.length > 0 &&
          ` It catches most ${gateShort(gateStrong.strong)} already.`}
        {gateStrong.weak.length > 0 &&
          ` Most ${gateShort(gateStrong.weak)} still slip past it, and that is the next thing to fix.`}
      </p>
      {gate.examples.length > 0 && (
        <ul
          className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4"
          aria-label="Images the screen turned away"
        >
          {gate.examples.map((e) => (
            <li
              key={e.imageUrl}
              className="overflow-hidden rounded-xl border border-graticule/70 bg-ocean-deep"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, remote Commons thumbnails */}
              <img
                src={e.imageUrl}
                alt={e.title}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="p-3 text-xs">
                <p className="font-semibold text-flare">
                  Turned away: {GATE_REASONS.find((g) => g.key === e.reason)?.label.toLowerCase()}
                </p>
                <p className="mt-1 text-chalk-dim">
                  <a
                    className="underline underline-offset-2 hover:text-chalk"
                    href={e.credit.sourceUrl}
                  >
                    {e.credit.author}
                  </a>
                  , {e.credit.license}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionHeading id="caveats" />
      <ul className="mt-4 list-disc space-y-3 pl-5 text-chalk-dim">
        <li>The test set is small, so the ranges are wide.</li>
        <li>
          The photos come from Wikimedia Commons, and CLIP learned from a huge scrape of the web
          that probably included some of them. That could make Atlas look better here than on photos
          it has never seen.
        </li>
        <li>
          Atlas hasn&apos;t been trained on geography at all yet. This is the starting line that a
          trained Atlas will have to beat.
        </li>
      </ul>

      <div className="mt-16 flex flex-wrap items-center gap-6">
        <Link
          href="/?daily"
          className="rounded-full bg-flare px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
        >
          Play today&apos;s five
        </Link>
        <Link
          href="/you"
          className="rounded-full border border-sonar/60 px-6 py-3 font-semibold text-sonar transition hover:border-sonar"
        >
          Test Atlas on your photo
        </Link>
        <a className="text-chalk-dim underline underline-offset-2 hover:text-chalk" href={REPO}>
          Code, data and results on GitHub
        </a>
      </div>
    </main>
  );
}
