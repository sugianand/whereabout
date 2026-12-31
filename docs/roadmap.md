# Build roadmap

One box is roughly one day of work and one to three commits. The daily build job takes the
first unchecked step that is not marked **[needs you]**, builds it with tests, ticks the box
and pushes. Steps marked **[needs you]** require a GPU, a large dataset download, an account
or a judgment call, so the job skips them and leaves a note under "Waiting on you" instead.

Rules for every step: tests pass, lint passes, small conventional commits, and no invented
numbers anywhere. Benchmark results only appear when produced by `eval/` from a real run.

**Every commit must change the game for players** (project owner, 2026-10-16): it either adds a
layer players can use (a mode, a control, a screen, more photos) or fixes a problem players hit
while playing, proven by a test that fails without it. Roadmap edits, docs and refactors ride
along inside that commit; they never go in a commit of their own. The commit message says what a
player now sees or can do. Before picking a roadmap step, play a full game on a phone and a
desktop viewport (the Playwright suite) and fix what is broken first.

## Milestone 1 — Playable shell

- [x] Repository, README, license, architecture notes
- [x] Geo core: haversine distance, scoring, tests
- [x] Rounds API: start round, single guess, server-side scoring
- [x] CI: lint and test the API
- [x] Web: Next.js + TypeScript + Tailwind app in `web/`, lint + type-check + build job in CI
- [x] Web: interactive globe (MapLibre GL, globe projection) with click-to-place pin
- [x] Web: game loop wired to the API — start round, guess, reveal the true location and a distance line
- [x] API: settings from environment, CORS for the web app, Dockerfile, `docker-compose.yml` for local dev
- [x] Web: five-round game with a summary screen
- [x] Web: Playwright end-to-end test of a full game in a real browser, run in CI
- [x] Data: photo catalog loaded from `data/curation/photos.csv` (id, image URL, lat, lon, place, author, license) with validation, replacing the dev fixtures
- [x] Curate the first 50 openly licensed photos (88 curated) into `photos.csv` (Wikimedia Commons, CC BY / CC BY-SA / CC0), outdoor, no people

## Milestone 2 — Atlas v0 and the evaluation harness

- [x] Eval: metrics module (accuracy at 1/25/200/750/2500 km, median error with bootstrap CI, mean game score, country accuracy, paired bootstrap between systems) built on `whereabout_api.geo`, with tests
- [x] ML: hierarchical zero-shot CLIP (country, then city) behind an `Encoder` protocol, with tests using a stub encoder, a country-only ablation and two baselines
- [x] CI: `atlas.yml` runs Atlas v0 on a GitHub runner, compares two CLIP models, commits `web/src/data/atlas.json` and `eval/results/atlas-v0.{json,md}`
- [x] Web: reveal animation with Atlas's pin, both arcs, both distances and Atlas's clues
- [x] Web: "How Atlas works" page that explains the pipeline with the real results table
- [x] API: the guess response includes Atlas's precomputed guess, distance and score, so the API backend plays against Atlas too
- [x] Eval: per-continent breakdown and a failure gallery (the photos Atlas missed by most) in the results page
- [x] ML: "where Atlas looked" occlusion saliency with a deletion-test faithfulness check, shown in the reveal (docs/decisions/0003)
- [x] Web + ML: Pocket Atlas, "test Atlas on your own photo" entirely in the browser, with a browser-vs-PyTorch parity test (docs/decisions/0004)
- [ ] **[needs you]** Download Im2GPS3k / YFCC4k test sets and run the first public benchmark

## Milestone 2.5 — Fresh games, a bigger world, visibly AI

Priority from the project owner (2026-10-13): a visit should never open on the same photos,
the catalog should grow to about 1,000 photos screened by AI rather than by eye, and the site
should show the model at work. These steps come before the rest of Milestone 3.

- [x] Web: every visit opens a fresh random five-photo game; the Daily Five moves behind a button, with tests for both modes
- [x] ML: AI scene gate, CLIP zero-shot screening for people, indoor scenes, text that gives away the place and non-photos, with thresholds checked against the 88 hand-reviewed photos and a small labelled reject fixture (`ml/src/whereabout_ml/scene_gate.py`)
- [x] ML: make the gate's indoor and not-a-photo reasons useful: the first calibration run (`data/scene_gate/report.md`) capped both thresholds at 1.0 because catalog photos scored near 1 (indoor: wm077; not-a-photo: wm126), so neither caught its labelled rejects. Cause: probability scores saturate near 1 and thresholds were rounded to three decimals. Scores and thresholds are now log-odds, and the report lists the catalog photos closest to each threshold for review (`data/scene_gate/README.md`); the `scene_gate.yml` run on push recalibrates and commits the new counts
- [x] Data: Commons harvester in CI: Quality and Featured images found by geosearch around GeoNames places in every 10° cell, grid-balanced, run through `ingest.py` (license capture, dedupe against the catalog) and the scene gate, place and country from the GeoNames gazetteer, pass/reject counts per reason (`ml/src/whereabout_ml/harvest.py`, `.github/workflows/harvest.yml`, output in `data/harvest/`)
- [x] Data: widen the harvest and grow the catalog from it: the first run (`data/harvest/report.md` at the time: 1,046 assessed files near 820 seeds, 307 harvested) showed discovery was the bottleneck, so the defaults are now 12 seeds and 30 candidates per cell, and seeds, candidates, per-cell cap, target and merge limit are workflow inputs. Its photos included many birds, insects and flowers, so the scene gate gained a `close_up` reason (nothing to locate) with its own fixture rows, calibrated, like every reason, on the hand-reviewed `wm` photos only. The harvest workflow now appends up to 150 harvested photos per run to `photos.csv` in grid-balancing order (`ml/src/whereabout_ml/merge_harvest.py`), rebuilds `photos.json` and starts the quality, labels and Atlas workflows; the Scene gate workflow starts the harvest when its thresholds change. The game and the API deal only photos Atlas has guessed (`web/src/lib/game/playable.ts`), so new photos appear once the Atlas run covers them
- [x] CI: Atlas runs on the larger catalog within runner limits: image embeddings are cached per model, photo and image bytes (`ml/src/whereabout_ml/embedding_cache.py`), so each run only encodes new photos and reused guesses equal fresh ones; new saliency maps get a 90-minute budget per run and the workflow queues another run for photos still without a map (their guesses ship meanwhile); the 150-photo merge limit is lifted, so a whole harvest joins the game at once
- [x] Web: the site loads photos and Atlas's guesses in chunks so the bundle stays small: the home page ships only the playable ids and a content-hash version, the build writes one record per photo (`out/game-data/<version>/<id>.json`, from `web/src/app/game-data/[version]/[file]/route.ts`) and a game fetches the five it deals (`web/src/lib/game/deck.ts`); `npm run check-bundle` in CI fails if catalog data reaches the home page's scripts again
- [x] Web + ML: "Atlas's thinking" at the reveal, part one: Atlas's shortlist of likeliest countries with confidences, the right one marked (`atlas-v0` reports five; the city step still searches three)
- [x] Web + ML: "Atlas's thinking", part two: a probability heatmap over the globe at the reveal; each guess in atlas.json carries `belief` (every country at p >= 0.005, 3 decimals; `belief_from_probabilities` in `ml/src/whereabout_ml/run_atlas_v0.py`, passed through by `api/src/whereabout_api/atlas.py`) and the globe shades those countries in the Atlas colour under the borders (`web/src/lib/belief.ts`, `web/src/lib/countryIds.ts`, `web/src/components/Globe.tsx`); it appears once the CI Atlas run regenerates `atlas.json`
- [x] Web: "How Atlas works" gets an AI-curation section with the gate's real pass/reject counts and example rejects ("Choosing the photos", from `web/src/data/scene_gate.json`, rebuilt by `scene_gate.yml`)
- [x] Web: Pocket Atlas on the home page, "Try Atlas on your photo" (CLIP in the browser) as a first-screen card in the game header, one line on phones so the photo stays the hero
- [x] ML: retrieval refinement, kNN over CLIP embeddings of geotagged reference photos (harvested, never game photos), compared with Atlas v0 by the paired bootstrap in `eval/`; ships only if it wins. Within Atlas's country the pin moves to the weighted medoid of the 10 most similar reference photos (`ml/src/whereabout_ml/retrieval.py`); references are any licensed geotagged Commons JPEGs near GeoNames seeds, never game or harvested photos, with a leakage guard (`ml/src/whereabout_ml/reference_set.py`, `data/reference/`); the Atlas workflow collects them, scores the refined system in the results table and lets it play only if the paired 95% interval is below zero (docs/decisions/0005); "How Atlas guesses" says which. Its first result appears after the CI run

## Milestone 2.6 — Game layers

Priority from the project owner (2026-10-14): the game opens straight into round one, then grows
layers that give players reasons to come back. Everything here runs in the static site with no
accounts; anything stored about a player stays in their browser.

- [x] Web: first screen is round one: a blurred placeholder holds the photo's place while it loads (no spinner, no splash), and first-time visitors get a small card over the photo, "Guess where this was taken. Atlas, our AI, is guessing too. Beat it.", dismissed by their first tap on the photo or globe and never shown again (browser storage in try/catch, so the game works without it); an end-to-end test that the photo is the first thing on screen and the card does not come back (`web/src/lib/intro.ts`, `placeholderUrl` in `web/src/lib/photoSources.ts`, `web/e2e/game.spec.ts`)
- [x] Web + API: hints for points: up to three clues per round, each lowering the round's maximum score (5,000, then 4,000, 3,000, 2,000): continent, then driving side, then climate group, from `data/labels/concept_labels.csv` bundled at build (`scripts/build-catalog.mjs` joins them into `photos.json`; `labels.yml` rebuilds it). The API hands out hints (`POST /api/v1/rounds/{id}/hints`), counts them and scores the guess server-side; the guess request's `hints_used` must match its count. Both sides build the same clues and scores, checked against `data/fixtures/hint_cases.json` (`api/src/whereabout_api/hints.py`, `web/src/lib/hints.ts`, e2e test on desktop and phone)
- [x] Web: Daily Five share card: a spoiler-free result (a distance band per round and whether you beat Atlas, no photos or place names) copied to the clipboard or sent with the Web Share API, with tests that nothing in it gives a location away (`web/src/lib/share.ts`: previewed on the summary screen; the shared link keeps only `?daily`; a test runs every catalog photo through the card and checks the text is identical to a game with no places at all)
- [x] Web: your record against Atlas: games played, rounds won against Atlas, best game and Daily Five streak, kept only in this browser, shown on the summary screen with a reset button, with tests for streaks across days and time zones (`web/src/lib/playerRecord.ts`: streaks count UTC puzzle days, so a replay or a time zone never moves them; the game joins the record once, when the player opens the summary; reset asks to confirm)
- [x] Web: difficulty tiers: Easy, Medium and Hard games picked by how far Atlas v0 actually missed each photo (thirds of the real errors in `atlas.json`, labelled "how hard it was for Atlas"), chosen next to the Daily Five; tests that tiers come from the data and every tier can fill a five-photo game (`web/src/lib/game/tiers.ts`: thirds by haversine error, ties by id, built into the deck at build time; a picker beside the Daily Five button, `?tier=` in the URL, "Play another Hard game" on the summary; no picker on the API backend, which deals its own photos)
- [x] Web: Country Streak: name the country by tapping it on the globe, one photo after another until the first miss; best streak kept in the browser; tests for the country hit test and the streak rules (`/streak`, linked from the game header: `web/src/lib/countryHit.ts` hit-tests the globe's own 1:110m shapes, unwrapping rings that cross the antimeridian; `deck.streakIds` deals only photos whose country the globe draws; rules in `web/src/lib/game/streak.ts`; the pick and the answer are filled in on the globe; e2e on desktop and phone)
- [x] Web: on phones the reveal keeps the answer in view: the result card shows the place, both distances and the verdict, Atlas's reasoning folds behind "How Atlas guessed", the camera frames the arcs between the header and the card, and the map credits no longer run over the round progress (e2e test plays five rounds on a phone viewport)
- [ ] **[needs you]** Rooms: friends play the same five photos live and see each other's pins at the reveal; needs a hosted API with Redis (`docs/architecture.md`) and a choice of host

## Milestone 3 — Data pipeline

- [x] Geocells: adaptive cell builder with tests (cells split until each has enough images; a lat/lon quadtree in the spirit of S2, `ml/src/whereabout_ml/geocells.py`)
- [x] Labels: concept-label derivation from coordinates — driving side by country, with tests (`ml/src/whereabout_ml/labels.py`)
- [x] Labels: climate-zone and land-cover lookups from raster maps behind one interface, with tests on known coordinates (`ml/src/whereabout_ml/maps.py`, sources in `data/maps/README.md`)
- [x] Labels: in CI, download the Köppen-Geiger map and the WorldCover tiles the catalog needs, check known places against the real maps, and commit the catalog's concept labels (`.github/workflows/labels.yml`, `data/labels/`)
- [x] Data: ingestion pipeline for image metadata (license capture, perceptual-hash dedupe) on a small sample (`ml/src/whereabout_ml/ingest.py`, `.github/workflows/ingest.yml`, `data/ingest/`)
- [x] Data: geographic-block train/validation split with a leakage test (`ml/src/whereabout_ml/split.py`, output in `data/splits/`)
- [ ] **[needs you]** Pull 1–5M openly licensed training images (OSV-5M / MP-16) to storage

## Milestone 4 — Atlas learns (on a CPU runner)

The Atlas stages from `docs/architecture.md` that fit a GitHub runner: small heads fitted on
frozen CLIP embeddings, never fine-tuning the encoder (that needs a rented GPU). Each one is
scored by `eval/` against what plays now and ships only if it wins.

- [x] ML + Web: calibration: temperature scaling of Atlas's country probabilities, cross-fitted over 10° geographic folds so each photo is calibrated on the others, shipping only if held-out NLL drops; the reveal checks its "% sure" against the photos the game ships ("When Atlas is 60–80% sure, it names the right country in N of M photos", only for bands of 10 or more), and "How Atlas works" gets a "How sure it is" table with the run's held-out calibration error before and after (`ml/src/whereabout_ml/calibration.py`, `calibrate_guesses` in `run_atlas_v0.py`, `web/src/lib/game/sureness.ts`); the first fitted temperature appears after the CI Atlas run
- [x] Web + ML: Pocket Atlas uses the game's temperature: `atlas.yml` writes it into the pocket index, the browser divides its country logits by it, the browser-vs-PyTorch parity test covers it, and "Try Atlas on your photo" shows the same reality-check line as the reveal (the game plays ViT-L/14 but Pocket Atlas runs ViT-B/32, so the browser model gets its own temperature, fitted the same way: `pocket_calibration` in `run_atlas_v0.py`, `atlas-v0 --pocket-model` → `eval/results/pocket-calibration.json` → `pocket-atlas-index --calibration`; the pin still comes from the raw probabilities; bands are counted from held-out probabilities by `sureness_bands` in `calibration.py`. Playing a photo through Pocket Atlas also showed it had never worked: transformers.js's `web` build imports ONNX Runtime by bare name, which a browser cannot resolve, so every photo failed and the parity step timed out, and the index was never published; it now loads the self-contained build)
- [x] ML: clue heads: logistic-regression probes on frozen CLIP embeddings of the reference photos for driving side and climate group (labels from coordinates, `labels.py` and `maps.py`), scored on the geographic split against today's zero-shot clues; the reveal's clues come from whichever is more accurate (`ml/src/whereabout_ml/clue_heads.py`, docs/decisions/0006: `labels.yml` labels the reference photos (`concept-labels --references` → `data/reference/concept_labels.csv`) and queues an Atlas run; each game photo is predicted by a probe that never saw a reference photo from its 10° block, against the zero-shot climate clue mapped to Köppen groups and the driving side of Atlas's guessed country; a probe writes its clue only if the paired 95% interval of the accuracy gain is above zero; "How Atlas guesses" and `eval/results/atlas-v0.md` report both; the first result appears after the CI runs)
- [x] ML: a trained geocell head: a linear classifier over adaptive geocells (`geocells.py`) on frozen CLIP embeddings of the reference photos, with haversine label smoothing, fitted on the CPU runner and compared with the playing Atlas by the paired bootstrap; it plays only if the whole interval is below zero (`ml/src/whereabout_ml/geocell_head.py`, docs/decisions/0007: scored alone, and as the pin within Atlas's country, which is the one that can play so the country, "% sure", shortlist and heatmap stay consistent; the pin minimises expected distance under the cell probabilities; penalty and smoothing distance picked by 10° geographic cross-validation over the reference photos alone; "How Atlas guesses" says whether it plays; the first result appears after the CI Atlas run)
- [x] Web + ML: privacy gate for Pocket Atlas: the scene gate's people and indoor checks run in the browser before Atlas guesses, so a photo with people in it is declined with a reason, with a parity test against `scene_gate.py` (thresholds are per model, so `atlas.yml` recalibrates the gate for Pocket Atlas's ViT-B/32 OpenAI model on the same hand-reviewed photos and labelled rejects, `scene-gate --model ViT-B-32:openai` → `data/scene_gate/pocket/`; `pocket-atlas-index --gate` stores one direction per reason, `reject - accept`, in full precision; `screen()` in `pocket_index.py` and `web/src/lib/pocket/gate.ts` are pinned to each other and to `SceneGate` by `data/fixtures/pocket_cases.json`; a declined photo is never located; an index without a gate keeps Pocket Atlas closed; the first thresholds appear after the CI Atlas run)

## Milestone 5 — Pocket Atlas catches up

"Try Atlas on your photo" runs ViT-B/32 in the browser and only zero-shot text matching, while
the game's Atlas has a heatmap, saliency, retrieval and trained heads. Each step brings one of
those to the photos players bring themselves, still entirely on their device, and any learned
part plays only if `eval/` shows it beats what Pocket Atlas does now on the catalog photos.

- [x] Web + ML: Pocket Atlas's heatmap: at the reveal of your own photo the globe shades every country by how sure Atlas was, as the game's reveal does, and says how sure it was of the country you pinned ("It gave Peru 36%", "under 1%" for one it all but ruled out, nothing over the sea) (`belief_from_probabilities` moves to `ml/src/whereabout_ml/belief.py` and is ported as `beliefFromProbabilities` in `web/src/lib/belief.ts`; `locate()` in `pocket_index.py` and `locate.ts` both return `belief` from the tempered probabilities, pinned by `data/fixtures/pocket_cases.json`; the pinned country comes from `countryAt`, the globe's own shapes)
- [x] Web: "Where Atlas looked" on your photo: occlusion saliency in the browser (a grid of grey patches, each one re-embedded, scored by how much the chosen country's probability drops), with the deletion-test faithfulness check ported from `saliency.py` and pinned to it by a shared fixture; shown as an overlay on the photo after the guess, behind a button so phones only pay for it on request (`web/src/lib/pocket/saliency.ts`, pinned to `saliency.py` by `data/fixtures/saliency_cases.json`, which also pins numpy's round-half-to-even cell edges; `deletion_drops` is split out of `deletion_test` so both sides can run on the same random cells; the encoder hands out CLIP's preprocessed pixels and embeds each greyed copy as a batch of one, because the 8-bit browser model quantises activations over the whole batch and batching changed every embedding; a run is dropped as soon as a new photo replaces it; the Atlas workflow's parity test asks where Atlas looked on the parity photo with the real model and records its deletion test in `pocket-parity.json`)
- [x] Fix: Pocket Atlas's parity test never passed (cosine 0.80 on the Atlas run of 2026-10-27), so the index was never published and "Try Atlas on your photo" stayed closed. Three causes, each measured against open_clip on test images in Chromium: the browser's 8-bit model (now `fp16`, about 180 MB), Python reading photos without their EXIF orientation while browsers turn them upright (`load_rgb` in `clip_encoder.py`), and open_clip running OpenAI's weights with GELU instead of the QuickGELU they were trained with, which it only warns about (`force_quick_gelu`). The last two change the game's own Atlas too (ViT-L/14 and ViT-B/32 OpenAI), so `EMBEDDING_VERSION` and `SALIENCY_VERSION` are bumped and the next Atlas run re-embeds and re-maps every photo. The Atlas run after it reached 0.86, still short: a fourth cause, transformers.js resizing through a canvas, which barely antialiases a full-size photo on the way down to 224 px. The browser now computes CLIP's input itself, a port of Pillow's bicubic resample and torchvision's crop (`web/src/lib/pocket/preprocess.ts`, pinned byte for byte to Pillow by `data/fixtures/clip_preprocess_cases.json`, whose reference is checked against open_clip's own transform); on the test images, including a 12-megapixel one, browser and open_clip then agree to cosine 1.0000
- [x] ML: Pocket Atlas's retrieval, scored: the reference photos (the same ones, past the same leakage guard) embedded by the browser's ViT-B/32 OpenAI model refine Pocket Atlas's own zero-shot guesses on the catalog photos, judged by the same paired bootstrap as the game's refinement; reported in `eval/results/atlas-v0.md` ("Pocket Atlas: would retrieval help the browser's model?") and written into `pocket-calibration.json` as `retrieval`, so the index can follow the verdict; the game's Atlas is never changed by it (`reembed_references` and `pocket_retrieval` in `run_atlas_v0.py`; the first result appears after the CI Atlas run)
- [x] ML + Web: Pocket Atlas's retrieval in the browser, if the verdict above says yes: `pocket-atlas-index` ships the reference photos' ViT-B/32 embeddings (int8) with their coordinates and place names only when `pocket-calibration.json`'s `retrieval.ships` is true, `locate()` in `pocket_index.py` and `locate.ts` move the pin to the weighted medoid of the 10 nearest references within the chosen country as `retrieval.py` does, pinned to each other by `data/fixtures/pocket_cases.json`, and the reveal names the reference photo the pin moved to with its credit; if the verdict is no, note it here and move on. **Verdict: no** (Atlas run of 2026-10-27: refined minus unrefined median +276 km, 95% CI -150 to +512 km on 388 photos), so nothing ships to the browser and Pocket Atlas keeps its zero-shot pin; the Atlas run keeps scoring it, and a later yes reopens this step
- [x] ML + Web: Pocket Atlas's clue heads: the driving-side and climate probes refitted on ViT-B/32 reference embeddings (`clue_heads.py`), shipped in the index and run in the browser, each replacing the zero-shot clue only where its paired accuracy gain is above zero (`pocket_clue_heads` in `run_atlas_v0.py` scores each probe on the browser model's own embeddings against what "Try Atlas on your photo" shows today: its zero-shot climate clue, and the driving side of the country it guessed; a winner's weights go into `pocket-calibration.json` as one affine map with standardisation folded in (`export_probe`), `pocket-atlas-index` carries every winner as `clueHeads`, and `locate()` in `pocket_index.py` and `locate.ts` take that group's clue from the probe ("Arid climate", "Drives on the left"), pinned to each other by `data/fixtures/pocket_cases.json`; "How Atlas works" and `eval/results/atlas-v0.md` report the comparison; the first result appears after the CI Atlas run)
- [x] ML: distillation, scored: a country head on the browser's ViT-B/32 embeddings of the reference photos, trained to match the playing ViT-L/14 Atlas's calibrated country distribution, scored on the catalog photos against today's zero-shot Pocket Atlas by the paired bootstrap (`ml/src/whereabout_ml/distill.py`, `pocket_distillation` in `run_atlas_v0.py`, docs/decisions/0008: a correction added to Pocket Atlas's own zero-shot logits / T, so the strongest penalty is today's Pocket Atlas; L2 chosen by held-out cross-entropy against the teacher over 10° geographic folds of the references; each game photo scored by a head that never saw its fold; ships only if the NLL interval is below zero, top-1 accuracy does not drop and the pin it leads to is not clearly further away; written to `pocket-calibration.json` as `distillation` and reported in `eval/results/atlas-v0.md`; the teacher embeds the references a chunk at a time under `--distill-budget-minutes`, so the first verdict appears once a CI Atlas run has them all)
- [x] ML + Web: the distilled head in the browser, if the verdict above says yes: `pocket-atlas-index` carries `distillation.head` (int8 or fp16), `locate()` in `pocket_index.py` and `locate.ts` add it to the tempered zero-shot logits for the "% sure", shortlist, heatmap and pin, pinned to each other by `data/fixtures/pocket_cases.json`, and the reality-check line uses the head's held-out `sureness` bands; if the verdict is no, note it here and move on. **Verdict: no** (Atlas run of 2026-10-28, the first with all 4,322 reference photos embedded by the teacher: held-out NLL -0.043, 95% CI -0.113 to +0.031 on 388 photos; top-1 accuracy +2.3 points, CI -1.0 to +5.9), so Pocket Atlas keeps its zero-shot countries. The browser side is built and tested on the `pocket-distilled-head` branch, ready for a later yes; the Atlas run keeps scoring it. The verdict only arrived because the Atlas workflow now queues another run while distillation's teacher still has reference photos to embed

## Milestone 6 — Explore the world

Game layers that help players learn the world's places, not just score on them. Like Milestone
2.6, everything runs in the static site with no accounts, and anything stored stays in the browser.

- [x] Web: continent games: pick a continent in the same menu as the difficulty tiers ("Which photos": Any photos, Easy/Medium/Hard, then each continent that can fill a game) and play five photos all taken there; `?region=south-america` in the URL, a header line with the real photo count, "Play another Europe game" on the summary; no menu on the API backend (`web/src/lib/game/regions.ts`: continents from the catalog country via `continentOf`, rebuilt into the deck at every build; e2e on desktop and phone)
- [x] Web: the reveal shows the photo's true clues (driving side, climate group, land cover from `data/labels/concept_labels.csv`) next to what Atlas read, each marked right or wrong, so players learn which clues to look for (`web/src/lib/trueClues.ts`: land cover joins photos.json as `landCover`; Atlas's driving side is its own "Drives on the …" clue or else its picked country's, from a table pinned to `labels.py` by `drivingSides.test.ts`; climate is its climate clue read as a Köppen group; land cover is judged only where Atlas's "City"/"Modern skyline"/"European old town"/"No buildings" clue meets a map class that settles "built up", so water, wetland, "Village" and "Countryside" are shown unjudged; the API backend sends no labels, so its reveal has none; e2e on desktop and phone)
- [x] Web: your record by continent: rounds played and won against Atlas per continent, kept in this browser beside the existing record, shown on the summary with the continent you beat Atlas on most and least (`tallyContinents` and `continentStandings` in `web/src/lib/playerRecord.ts`: the continent comes from each answer's country via `continentOf`, a round is won exactly as the summary's `totals` counts it; a continent is ranked once it has 3 rounds against Atlas, shares compared exactly by cross-multiplying, ties to the continent with more rounds, and nothing is named until two ranked continents differ; records saved before this read back with an empty tally, and a tampered tally is dropped without losing the games or streak. Playing the Daily Five of 2026-10-29 also showed the real-clues e2e test looking photos up by place name, which five Kourou photos share, so it now finds the photo by its credit link, which the catalog test now keeps unique)
- [x] Web: replay a finished game: from the summary, open any round again to see its photo, both pins, the arcs and the distances (no new score) (each summary row is a button that reopens the game stage on that round: the photo, your pin, Atlas's pin and the arcs, with the reveal card marked "Round 2 of 5 again · no new score", stepping to the round before or after and back to the results; the game state stays `finished`, so nothing is re-scored or re-recorded; opening a replay pushes one history entry, so a phone's back gesture returns to the results, and the summary refocuses the row you came from without counting its total up again; `ReplayControls` in `RevealCard.tsx`; e2e on desktop and phone)
- [x] Web: Country Streak by continent: the streak deals from one continent's tappable photos, with its own best streak per continent (a "Which photos" menu on the streak, Anywhere or each continent with at least five tappable photos, from `streakRegions` in `web/src/lib/game/regions.ts`; `?region=europe` in the address, and the Country Streak link in a continent game opens on that continent; each continent's best is kept under `whereabout:country-streak-best:<slug>`, separate from the best from anywhere, which keeps its old key; the header, the miss card and the cleared screen name the continent; e2e on desktop and phone)

## Milestone 7 — Play together, anywhere

Reasons to bring friends in and to keep the game on a phone's home screen. Still the static site
with no accounts: anything shared travels in a link, anything kept stays in the browser.

- [x] Web: challenge a friend: the summary sends a link carrying the game's five photos and your score on each; whoever opens it plays exactly those photos, sees your score for each photo at the reveal and who won at the summary, and can send their own score back (`web/src/lib/game/challenge.ts`: `?challenge=<ids>_<scores>`, ids and points only; a link plays only with five different photos this deck can deal and five whole scores from 0 to 5,000, otherwise a fresh game with a one-line reason; no challenges on the API backend, which deals its own photos; e2e on desktop and phone opens the link in a second browser with nothing stored)
- [x] Web: Blitz: a timed game, a countdown ring on each photo (30 seconds), a guess locked in wherever the pin is when time runs out (no pin scores 0), with its own best kept in the browser; the timer pauses while the tab is hidden, with tests for the clock rules
- [x] Web: installable on phones: a web app manifest with icons, a service worker that caches the app shell and the photos a game has dealt so a started game survives a lost connection, and an e2e test that reloads the page offline mid-game (`src/app/manifest.ts` with icons rendered from `public/icons/icon.svg` by `scripts/build-icons.mjs`, which also replaces Next's default favicon; `src/sw/sw.ts` is bundled by `scripts/build-sw.mjs` as `postbuild` and precaches every page, script chunk, font and the MapLibre worker under a cache named by their hash; the rules are pure, in `src/lib/offline/cacheRules.ts`; once a game deals, `keepForOffline` hands the worker its five records and photos, and offline a photo at an uncached width gets the widest kept copy of the same file; Playwright blocks the worker in every other spec so `page.route` stays in charge, and `e2e/offline.spec.ts` turns on its service-worker networking so going offline cuts the worker off too. An offline reload replays the Daily Five from round 1, since a game in progress is not saved yet; other games deal new photos on reload, which offline cannot load)
- [x] Web: pick up where you left off: an unfinished game (any mode) is kept in the browser after every round, so a reload or a phone killing the tab reopens it on the same round with the same photos and score, offline too; a finished or abandoned game is cleared, with tests for each mode and an e2e reload mid-game (`web/src/lib/game/saved.ts`: one game under `whereabout:game-in-progress`, written once the player has pinned, hinted or guessed, after every move and on `pagehide`; it keeps the five ids, the scored rounds and the round on screen with its pin, hints taken and a Blitz round's time left, so a reload never refunds a hint or buys seconds; the reducer's `resumed` action reopens after the last round played, or on the fifth reveal so the game still joins the record; the plain address reopens any kept game, an address naming another game (`?daily`, `?tier=`, `?region=`, `?blitz`, a challenge) starts that one and lets the kept one go, a Daily Five resumes only on its day and nothing older than three days comes back; every field is validated on the way in; the API backend's rounds live on its server and aren't kept; e2e reloads an Easy game mid-round on desktop and phone, and the offline spec now picks the Daily Five up on round 2 after its offline reload)
- [x] Web: badges: milestones earned from the record already kept (first round won against Atlas, a pin within 25 km, a 5-day Daily Five streak, a round on every continent, a Hard game beaten), shown on the summary as they are earned, with tests that each comes from real play (`web/src/lib/badges.ts`: five badges kept in the record as `badges`; "First win", "Five-day streak" and "Globetrotter" follow from the record's totals, so records saved before badges get them back on load, while "Bullseye" (closest pin of a game within 25 km) and "Hard won" (a Hard game outscoring Atlas over the rounds it guessed, as the summary totals them) are noted by `gameFeats` as the game joins the record; "every continent" means the six inhabited ones, since the catalog has one Antarctic photo; a badge once earned is never taken away, and an unknown stored id drops only the stored list. The summary lists all five, lit when earned, "New" on the ones this game earned, and how to earn the rest; the results list is now labelled "Your rounds". e2e on desktop and phone plays a fifth Daily Five in a row and sees "Five-day streak" earned)
- [x] Web: feel: a short vibration on phones and a soft sound at the reveal, scaled to how close the pin landed, with a mute toggle remembered in the browser and nothing at all under reduced motion (`web/src/lib/feel.ts`: four bands by distance, within 25 km (the Bullseye badge's bar), 500 km, 2,000 km and beyond, each with a `navigator.vibrate` pattern that buzzes less and a Web Audio chime of sine notes that plays fewer, lower and quieter notes the further the pin; no pin chimes the far note without a buzz; nothing is a sound file. One speaker button at the end of the header's controls (`FeelToggle`) mutes both under `whereabout:feel`, and is not offered under `prefers-reduced-motion: reduce`, where nothing plays; the player's own taps and key presses wake the audio, since browsers only allow sound after one, so a Blitz time-out chimes too. Only Game reveals feel it, never a replay. iPhones have no vibration API, so they get the chime only. e2e on desktop and phone records the buzz and the notes played, mutes, and checks reduced motion)

## Milestone 8 — Come back tomorrow

Reasons to return to the game day after day, and to enjoy it more each time, on a phone or a
desktop. Still the static site with no accounts: anything kept stays in the browser.

- [x] Web: the Daily Five archive: any of the last 30 days' Daily Fives plays from `?daily=YYYY-MM-DD`, and the summary shows a calendar of those days with the score this browser kept for each and a tap to play any of them; a past day counts toward the record but never the streak (`web/src/lib/game/dailyArchive.ts`: a past day is a `daily` mode with `archive: true`, dealt by the same seeded shuffle over the photos the game has now; the first finish of each day is kept under `whereabout:daily-scores` and days leave as they fall out of the window; a day ahead of today or older than 30 days plays today's with a one-line reason; an archive game resumes after a reload on a later day, where today's Daily Five resumes only on its day; a shared result from a past day links to that day; e2e on desktop and phone)
- [x] Web: your map: a page that puts every photo you've played on the globe, coloured by how close your pin landed, with the countries you've seen counted, kept only in this browser (each finished round adds its photo id, distance and score to a capped history; the page reads it back through a validator; `/map`, `web/src/lib/playedMap.ts`: one entry per photo, newest last, capped at 400; linked from the summary; e2e on desktop and phone)
- [x] Web: rematch Atlas: a game of the five photos from your history where Atlas beat you by the most, offered on the summary once there are five such rounds, scored against your first try on each (`web/src/lib/game/rematch.ts`: a first try Atlas won joins a pool under `whereabout:rematch`, a photo leaves once you outscore Atlas on it in any game; the rematch is a browser-dealt `rematch` mode that resumes after a reload; the reveal shows your first try and the summary the totals; e2e on desktop and phone)
- [x] Web: a picture to share: the summary's share card also renders as an image (a canvas drawing of the five distance bands and who got closer, no places) sent with the Web Share API's files where the phone supports it, and downloaded otherwise (`web/src/lib/shareImage.ts`: `shareImageLayout` decides every tile and word of a 1080 px square from the text card's `ShareCard` alone, so the catalog-wide test that holds the text card to no places holds the picture too; `drawShareImage` only paints a layout, after the page's fonts load; who got closer is drawn as "You" / "Atlas" / "Tie" rather than emoji, which draw differently on every phone; `sendShareImage` shares the PNG with the text card's words and link only where `navigator.canShare` accepts files, treats a closed sheet as a choice and otherwise downloads `whereabout-<game>.png`; *Share as a picture* sits next to *Share result*; e2e on desktop and phone checks the downloaded PNG is 1080×1080 and that a file-capable share sheet gets it)
- [x] Data: postcards fetched in CI: each catalog photo's English Commons description and an English Wikipedia article about what it shows, committed to `data/postcards/postcards.csv` by the Postcards workflow (`whereabout_ml.postcards`: the description comes from the file page's `ImageDescription`, English-only, plain text, trimmed to 240 characters; the article is the first depicted Wikidata item (P180) with an enwiki article and a coordinate within 25 km of the camera, else the first part of the place name whose article lies within 30 km; nothing is guessed, so a photo with neither gets no row; descriptions are CC BY-SA 4.0 Commons page text attributed to the photo's file page, articles are only linked; the harvest starts the workflow when the catalog grows)
- [x] Web: a round's postcard: the catalog build folds `data/postcards/postcards.csv` into the photos JSON, and the reveal shows the description and a *Read about it on Wikipedia* link under the place, attributed to the photo's Commons page, so every round teaches one thing about the place (a test holds every postcard id to the catalog; e2e on desktop and phone) (`joinPostcards` in `web/scripts/build-catalog.mjs` writes each photo's `postcard` as a description, an article or both, dropping a description over 240 characters or an address that isn't English Wikipedia; `PostcardNote` sits right under the place name, outside the phone fold, so it shows every round without a tap; on phones a description longer than one line is cut with a *More* button, measured from the layout, and its "Description: Wikimedia Commons, CC BY-SA 4.0" credit shows with the whole text; a kept game reads a postcard back only in that shape (`isPostcard` in `web/src/lib/postcard.ts`), and the reveal links only English Wikipedia addresses whatever was stored; the Postcards workflow now rebuilds the site's catalog in the same commit; the API backend sends no postcards. e2e on desktop and phone deals the longest postcard first through a challenge link and checks the card still leaves the answer in view on a phone)

## Milestone 9 — Play your way

Choices that make each game fit the player, and new ways to play that are fun on a phone and a
desktop alike. Still the static site with no accounts: anything kept stays in the browser.

- [x] Web: miles or kilometres: every distance a player reads follows the browser's language region on a first visit (miles in the US and its territories, the UK, Liberia and Myanmar), with a *km | mi* switch on the reveal, the results and your map that changes every distance at once and is remembered in the browser (`web/src/lib/units.ts`: `defaultUnits` reads the first language that names a region with `Intl.Locale`; the choice is kept under `whereabout:units`, held for the visit when storage is blocked; `useUnits` in `useUnits.ts` is a `useSyncExternalStore` over a same-tab event and the storage event, so every distance follows one tap and a change made in another tab; `formatDistance(km, units)` in `geo.ts` reads under a tenth of a mile in feet; the share picture's legend and your map's closeness labels come from the same bands in the player's units; scoring, bands and everything stored stay in kilometres, and the Atlas research page keeps kilometres, the unit its benchmarks use. Unit tests pin jsdom to a kilometre region; e2e on desktop and phone plays a Daily Five in a US browser, switches on the reveal and the results, and finds the map's legend in miles, and a German browser reads kilometres)
- [x] Web: Survival: an endless game with a 5,000-point health bar that each round's miss takes a bite out of (a pin within 25 km heals), played until health runs out, with its own best kept in the browser; `/survival`, linked from the results screen (its own page beside `/streak` rather than `?survival`, since it shares none of the five-round game's dealing, resume or summary), the reducer's rules unit-tested, e2e on desktop and phone (`web/src/lib/game/survival.ts`: a round is scored with `scoreDistance` and bites half the points it missed, so a pin in the right region costs a few hundred and one on the wrong continent over 2,000; a pin within 25 km bites nothing and heals 1,000 up to the full bar; the run ends on the round that empties the bar, which doesn't count as survived; the best run is the most photos survived, then the most points, kept under `whereabout:survival-best` after every round and validated on read; the reveal shows both pins and Atlas's distance, in the player's units)
- [x] Web: pass and play: two to four players take turns on one phone or laptop, each pinning the same photo behind a "pass to" screen that hides the last pin, then one reveal shows every pin, Atlas's and a running table; e2e on desktop and phone (`/pass-and-play`, linked from the results screen; `web/src/lib/game/passPlay.ts`: a pure reducer through `pass` → `pinning` → `revealed` → `finished`, five photos dealt in the browser by the seeded shuffle; the pass screen covers the whole stage and the globe gets no pin until the next player takes the device; who pins first moves one seat along each round; rounds score with `scoreDistance`; `standings` ranks every player with Atlas, a tie sharing a place, and `winners` names the players on top; names are trimmed to 16 characters, empty ones read *Player N*, and the table's names are kept under `whereabout:pass-players` for next time. The globe draws a labelled guess as its own numbered pin (`RevealView` guesses take an optional `label`), so each seat's pin reads on the reveal; unit tests for the rules and the screens, e2e on desktop and phone plays a two-player game to the final table and checks the card stays on screen)
- [x] Web: your closest calls: a gallery on your map page of the five rounds where your pin landed closest, each with its photo, both pins' distances and a link to play that photo's continent, from the history already kept (`web/src/lib/closestCalls.ts`: `closestCalls` ranks the pinned entries by distance, a round with no pin never counts, ties go to the higher score and then the newer round; Atlas's distance is measured from its guess in the photo's game record to the answer kept with the round, and a tenth of a kilometre either way is a dead heat; *Play <continent>* links to `?region=` only when that continent can fill a game. `ClosestCalls` fetches just those photos' records, one by one, so a photo the site no longer deals or a failed request only costs its card the photo and Atlas line; each card shows a 500 px Wikimedia thumbnail credited to its Commons page and reads distances in the player's units. The map page passes only the deck's version, ids and continents. Unit tests for the ranking and the cards; e2e on desktop and phone plays two rounds, finds both photos and Atlas lines in the gallery, nearest first, and follows a continent link into its game)
- [x] Web: the game in one picture: the summary draws all five rounds' arcs on one globe, flying from round to round, so the whole game is seen at once before the list (`web/src/lib/gameTour.ts`: `tourStops` makes one stop per round from the results, with the player's pin when there was one and Atlas's when it played; `tourReducer` is the tour's state machine: it starts on round one, `advance` flies on after each round's flight and hold and pulls back to the whole game after the last, `show` jumps to a round and stops the tour with every arc drawn, `replay` starts again; `gameCamera` centres on the mean of every point as a unit vector, so a game across the antimeridian centres on the Pacific, and zooms on the reveal's curve (`zoomForSpan`, now shared with `revealCamera`) to fit the furthest point; the tour never zooms past 4. `GameTour` sits between the score and the list: a non-interactive globe, so it never traps a scroll on a phone, whose round's arcs draw in as the camera flies and whose numbered gold pins drop once each; a live caption names the round, the place and both distances in the player's units; buttons pick any round or the whole game and *Fly through again* replays it; reduced motion, or coming back from looking at a round, opens on the whole game. Unit tests for the stops, cameras, arcs and state machine and for the component on the MapLibre stand-in; e2e on desktop and phone plays a Daily Five, watches the tour reach the whole game with five numbered pins, picks a round and replays it)

## Milestone 10 — Quick games and a sharper Atlas rival

Short, phone-friendly ways to play between full games, and more of Atlas as a rival you can read.
Still the static site with no accounts: anything kept stays in the browser.

- [x] Web: Further North: two photos side by side (stacked on phones), pick the one taken further north; a right pick keeps the second photo and deals a new one beside it, the first wrong pick ends the run, with its best streak kept in the browser; `/further-north`, linked from the results screen (`web/src/lib/game/furtherNorth.ts`: a pure reducer through `picking` → `answered` → `cleared`; photos under `TIE_DEGREES` (1°, about 110 km) apart count either pick as right and the reveal says so; the reveal names both places with their latitudes, the north-south distance in the player's units and a pole-to-pole scale, and Atlas's pick (the photo whose Atlas guess lies further north, judged on the true latitudes) with its tally for the run; the best is kept under `whereabout:further-north-best` after every right pick; keys 1 and 2 pick; only the pair and the next photo are fetched. Unit tests for the rules and the screen, e2e on desktop and phone plays a run to its first miss)
- [x] Web: Atlas's verdict line at every reveal: one sentence in Atlas's voice built from the real round (how sure it was, who got closer, by how far), so the rival has a personality, with tests that every line comes from the round's own numbers (`web/src/lib/atlasVoice.ts`: `atlasLine` joins a sureness clause (sure at 60% or more, a lean from 30%, a hunch below; right, or naming the real country) and an outcome clause decided by points as on the card: the margin in the player's units, *just* under `CLOSE_KM` (50 km), a closer pin that lost on points blames its hints, a missing pin and ties get their own lines; equivalent phrasings are picked from the photo id so a replayed round reads the same. The card shows it as *Atlas: “…”* outside the phone fold, in place of the plain verdict; phones show the outcome half alone so the card keeps under half the screen (how sure Atlas was is in the fold), which stays in the screen-reader announcement with the line after it. Unit tests for every case and a seeded 400-round check that every number stated is the round's own; e2e on desktop and phone checks the line on a Daily Five reveal against atlas.json)
- [x] Web: Odd one out: four photos, three from one continent and one from another; tap the odd one, endless until the first miss, with its best kept in the browser and Atlas's answer from its own guesses; `/odd-one-out`, linked from the results screen (`web/src/lib/game/oddOneOut.ts`: `dealQuad` picks a continent of `deck.regions` with three photos and any other for the odd one, at a random place among the four, keeping back photos already dealt this run while each continent has fresh ones; `oddReducer` goes `picking` → `answered`, and a wrong tap ends the run; `atlasOdd` reads each photo's continent from Atlas's top country and picks the one that reads differently from the other three, falling back on its pin furthest from its other three when the continents don't split three and one; a photo Atlas never guessed sits it out of that quad. The best is kept under `whereabout:odd-one-out-best` after every right tap; keys 1 to 4 tap; the quad on screen and the next one are fetched. On phones the reveal card sits under the two-by-two grid, which shrinks, so every continent and place stays readable; wider screens lay it over the photos. Unit tests for dealing, Atlas's rule, the reducer and the screen; e2e on desktop and phone plays a run to its first miss and checks each answer against the catalog's countries)
- [x] Web: your bests in one place: the results screen's mode links show each quick mode's best kept in this browser (Blitz, Country Streak, Survival, Further North) beside its name, so a player sees what to beat before opening it (`web/src/lib/game/quickBests.ts`: `loadQuickBests` reads each mode's best back through that mode's own loader, so nothing new is stored and a value a mode refuses is refused here too; `bestStreak` shows the longest Country Streak from the all-world best or any continent's, naming the continent when one went longer; `bestLine` reads each as its card shows it. `QuickGames` on the summary lists Blitz (a button that deals one, browser-dealt games only), Country Streak (from a continent game, that continent's), Survival, Further North and Odd one out, each with *Best: …* or *No best yet* beside its name, read after hydration; a Blitz just finished shows its own best at once. Unit tests for the loaders and lines and the cards; e2e on desktop and phone seeds bests, plays a Daily Five, checks every card's best and width and starts a Blitz from its card)
- [x] Web: keyboard and gesture help: a `?` key on desktop and a help button on phones open one sheet listing every control of the screen in view (pin, zoom, hints, picks), with an e2e check that each listed key works (`web/src/lib/controls.ts`: `CONTROLS` lists each screen's controls (a round, Further North, Odd one out) by group, each with what it does, its keys (a label and the key a test presses), its click and its gesture; `isShortcut` takes a bare key press that isn't typing into a field. `ControlsHelp` is the ? button in each screen's header and a `?` listener on the window; the sheet is a modal dialog that keeps focus on its close button, stops its own key presses so the screen's shortcuts never act behind it, and closes on Esc, its button or a tap outside, giving focus back. Keys and clicks show on a keyboard-and-mouse screen and gestures on a touch one, from CSS (`hover: none` and `pointer: coarse`) alone. A round gains H for a hint and G to guess where the pin is, from anywhere on the screen; the quick games' 1 to 4 now ignore typing and held keys. Unit tests for the lists, `isShortcut` and the sheet; e2e on desktop opens each screen's sheet with `?` and presses every key it lists, failing if a listed key goes unchecked, and on a phone taps the button and finds every gesture on screen)

## Milestone 11 — Every way to play, and new ones

Make every mode easy to find from the first screen, then add quick games with fresh mechanics
that read well on a phone. Still the static site with no accounts: anything kept stays in the
browser.

- [x] Web: every way to play from any screen: a *Games* button in the header of a round and of every quick game opens one sheet listing the five-round game, each quick game with its best kept in this browser, and pass and play, the screen's own mode marked *Playing now*; before it, a first-time player saw only Blitz and Country Streak until they finished a game (`web/src/components/GamesMenu.tsx`: a modal dialog in the style of the `?` sheet that focuses its close button, keeps Tab and Shift+Tab inside it, stops its key presses so a round's H or a quick game's 1 to 4 never act behind it, and closes on Esc, a tap outside or a pick; the cards are `QuickGames` in a compact form, which now takes the `current` mode (shown, not linked) and a `blitzHref`, so away from the five-round game Blitz opens `/?blitz`; from a Blitz, *Five rounds* deals an untimed game on the spot; the round header's separate Blitz and Country Streak buttons fold into the menu, so the header has fewer controls to fit at 320px. Unit tests for the sheet's lists, focus and keys; e2e on desktop and phone opens it from round one, walks Odd one out → Further North → Blitz → Five rounds through it, and checks the button fits every quick game's header at 360px)
- [x] Web: How far apart?: two photos and a distance slider on a log scale from 10 km to 20,000 km; set how far apart you think they were taken, scored by how many times off you were, five pairs a game with Atlas's own estimate from its two guesses beside yours and a best kept in the browser; `/how-far`, in the Games menu (`web/src/lib/game/howFar.ts`: the slider has 400 steps, each about 2% further, from `stepToKm`; `timesOff` compares the estimate and the great-circle distance after clamping both to the slider's range, so two photos in one town are 10 km apart, and `scoreRatio` gives 1,000 points when exact, 699 at 2× off and none from 10×; `dealPairs` makes the first, third and fifth pairs two photos from one continent and the others two from different continents (from `deck.regions`), so a game uses the whole slider; `howFarReducer` goes `setting` → `answered` → `finished`; Atlas's estimate is the distance between its own two guesses, scored the same way, and a pair it hasn't guessed both photos of it sits out. The best is a whole game's points, kept under `whereabout:how-far-best` when the fifth pair is answered and shown on its Games menu and results-screen card. The reveal names both places, says how many times too far or too close you were, and places the truth, your estimate and Atlas's on the log scale in the player's units; the slider and the card sit under the photos, never over them. The slider takes ← → and Enter locks in, and `isTypingTarget` no longer counts a range slider as a field, so `?` opens the controls sheet from it. Unit tests for the scale, scoring, deal, reducer and screen; e2e on desktop and phone plays a whole game and finds its best in the Games menu, and the help e2e presses every key it lists)
- [x] Web: Which way?: one photo is where you stand and another is where you're headed; pick the compass direction (eight points) of the second from the first by the great-circle starting bearing, endless until the first miss, the reveal drawing the route on the globe and naming the bearing, with Atlas's pick from its own guesses; `/which-way`, in the Games menu (`web/src/lib/game/whichWay.ts`: `initialBearing` is the great-circle starting bearing and `pointOf` snaps it to one of eight 45° points; `judgeWay` counts a pick within 22.5° plus `EDGE_DEGREES` (5°) of the bearing, so a heading near the line between two points counts for either and the card says so; `wayReducer` goes `picking` → `answered`, a right pick travels on with photo 2 becoming where you stand, and a stop under `MIN_KM` (150 km) or over `MAX_KM` (19,000 km, nearly antipodal) from where you stand is dealt again (`redeal`); Atlas picks the point of the bearing between its own two guesses, judged on the true bearing, and sits out when it hasn't guessed both photos apart; `flatBearing` is the straight line on a flat map, and the card notes when its point differs from the great circle's. The globe waits, inert, under the photos and draws the route at the reveal (pin 1 where you stood, the gold pin where you were headed); the card carries a compass dial (the bearing as a gold needle, your pick's wedge, Atlas's pick as a dot) and both photos' credits, under half the screen on phones. The best run is kept under `whereabout:which-way-best` after every right pick and shows in the Games menu and on the results screen; keys 1 to 9 pick on a number pad's layout. Unit tests for the bearing, points, judging, deal, reducer and screen; e2e on desktop and phone travels until the first miss checking the card and route on the globe, and the help e2e presses all eight keys)
- [x] Web: today's Further North: a daily run dealt from the UTC date with the seeded shuffle, so everyone plays the same pairs that day, one try a day with a spoiler-free share line, kept per day in the browser; `/further-north/daily`, linked from the free runs' header (`web/src/lib/game/northDaily.ts`: `dailyNorthOrder` shuffles the deck with its own seed, `whereabout:further-north:<day>`, apart from the Daily Five's; the run is kept under `whereabout:further-north-daily` after every pick (streak, Atlas's tally, how it ended), the latest 30 days, validated on read, so a reload resumes at the next pair through the reducer's new `start.from` and a finished day shows its result, the share and the time to the next run instead of dealing it again; it never touches the free runs' best; `northDailyShare` is the day, a green square per pair and a red one for the miss (a flag when every photo was called) and Atlas's tally, with the page's bare address, so it names no place or photo. Unit tests for the order, the kept days, the share line and resuming, and for the screen; e2e on desktop and phone plays today's run to its miss, reloads to the result and copies the share line)
- [x] Web: today's Odd one out: the same for Odd one out, its quads dealt from the UTC date, one try a day, resumed after a reload and shared as counts only, kept per day in the browser; `/odd-one-out/daily`, linked from the free runs' header (`web/src/lib/game/oddDaily.ts`: `dailyOddDealer` runs the free runs' own `dealQuad` on a random stream seeded by `whereabout:odd-one-out:<day>`, keeping back photos already dealt, so quad n is always the day's nth draw and a reload replays the stream past the quads already answered (`skip(streak)`) into the reducer's new `start.from`; the run is kept under `whereabout:odd-one-out-daily` after every tap, apart from the free runs' best, and a finished day shows its result, the share and the time to the next run; `oddDailyShare` is the day, a green square per quad and a red one for the miss, and Atlas's tally, naming no photo. The per-day store, squares and countdown move to `web/src/lib/game/dailyRuns.ts` and the share button and result screen to `web/src/components/DailyRunShare.tsx`, shared with today's Further North. Unit tests for the dealer, the kept days, the share line and resuming, and for the screen; e2e on desktop and phone checks a fresh player gets the same quad, resumes after a reload, ends on a miss, reloads to the result and copies the share line)
- [x] Web: Atlas's quick-game record: your map page shows how Atlas's picks in Further North and Odd one out runs you played compare with yours (rounds each got right), kept from the runs already played in this browser (`web/src/lib/game/quickRecord.ts`: free runs call `recordFreeRound` as each round is answered, adding to a per-game tally of runs, rounds, rounds right and the rounds Atlas played and got right under `whereabout:quick-record`, read back only when consistent; today's runs are never recorded there but read from the days each game already keeps (`dailyTally`: a day's streak is its right rounds, a miss is one round more), so the days already played count from the start and nothing counts twice; `standing` compares each side's whole-number rate over its own rounds, as Atlas sits out a round it never guessed every photo of, and `standingLine` says who is ahead by how many points, or that it's level or Atlas hasn't played yet. `QuickRecord` sits under the map page's rounds, shown once a quick-game round has been played, even before a five-round game: a card per game played with its runs (and how many were today's), the line, a bar for you and one for Atlas (each a labelled meter) and links to a free run and today's run. Unit tests for the tallies, storage, daily reading and lines and for the cards; component tests check free runs record and daily runs don't; e2e on desktop and phone plays an Odd one out run to its miss and checks the map's card against the run's own reveal)

## Milestone 12 — Every day, a reason to play

Close the gaps between the quick games' daily runs, put every one of today's games on one screen,
and add two quick games with new mechanics that play well with a thumb. Still the static site with
no accounts: anything kept stays in the browser.

- [x] Web: today's Which way?: a daily journey dealt from the UTC date with the seeded shuffle, the same stops for everyone that day, one try a day, resumed after a reload and shared as counts only; `/which-way/daily`, linked from the free runs' header (`web/src/lib/game/wayDaily.ts`: `dailyWayOrder` shuffles the deck with its own seed, `whereabout:which-way:<day>`; Which way? deals again a stop that makes no fair question from where you stand, so the streak can't say where the journey is: the run keeps the photo you stand at (`at`, a new optional field of the shared `DailyRun`, validated on read) after every pick under `whereabout:which-way-daily`, and `resumeWayOrder` plays on from that photo in the day's order through the reducer's new `start.from`; the skips depend only on where the photos were taken, so a resumed run is the one everyone plays from that stop. A finished day shows its result, the share and the time to the next run, and never touches the free runs' best; `wayDailyShare` is the day, a green square per stop and a red one for the miss, and Atlas's tally. Unit tests for the order, resuming past a stop dealt again, the kept days and the share line, and for the screen; e2e on desktop and phone checks a fresh player gets the same first stop, resumes after a reload on the reveal, ends on a miss, reloads to the result and copies the share line)
- [x] Web: today's How far apart?: the five pairs dealt from the UTC date for everyone, one try a day, resumed after a reload at the next pair, a share line of each pair's points as coloured squares and the total, kept per day in the browser apart from the free games' best; `/how-far/daily`, linked from the free game's header (`web/src/lib/game/farDaily.ts`: `dailyFarPairs` shuffles the deck with its own seed, `whereabout:how-far:<day>`, and pairs it with the free game's near-and-far deal; a game here is its pairs' scores, so the day keeps every pair's result under `whereabout:how-far-daily`, validated on read through the generic `loadKeptDays`/`rememberKeptDay` now under `dailyRuns.ts`, and the reducer's `start.results` picks up at the next pair or ends the game; a finished day shows its result, the pairs, the share and the time to the next deal. The share gives points only: 🟩 for 800 or more, 🟨 for some, 🟥 for none, and Atlas's total)
- [x] Web: Today: one page (`/today`, in the Games menu and on the results screen) listing every daily game (the Daily Five and today's Further North, Odd one out, Which way? and How far apart?) with this browser's state for each (not started, under way, or its result), the time to the next deal, and one share line that gathers every result played today (`web/src/lib/game/today.ts`: `todayGames` keeps no record of its own, it reads each game's day back through that game's own validated loaders, plus the kept game in progress for a Daily Five under way; `todayShare` carries finished games only, scores and counts, so it spoils no photo. The page rereads the clock every 30 seconds and when it comes back into view, so it moves to the new deal at midnight UTC. The share button now takes its focus before paint, which also ends a unit-test race that failed a Deploy site run. Unit tests for every game's states, the share, the day rolling over and the page coming back; e2e on desktop and phone goes in from the Games menu, plays a real pick, shares the day, and finishes a Daily Five to find it counted)
- [x] Web: Hot and cold: one photo, up to three pins; after each wrong-country pin the reveal says how far off it was and gives a compass arrow toward the place (no name), scored by the best pin with a bonus for fewer tries, five photos a game against Atlas's single pin, with a best kept in the browser and in the Games menu (`web/src/lib/game/hotCold.ts`: a reducer over a photo's pins; a pin in the photo's country by `countryAt` ends the photo, as does the third, and a miss, the sea included, gives `hotClue`: the distance, the great-circle starting bearing from that pin and, from the second pin, warmer or colder. A photo scores its closest pin, so a near miss outranks a far find in a wide country, plus `PIN_BONUS` of 1,000, 500 or 0 for the pin that found it; Atlas's one pin is scored by the same rules, its bonus the first pin's. Dealt from `streakIds`, so every country can be tapped. `web/src/components/HotCold.tsx` plays it, and `Globe`'s new `trail` keeps missed pins numbered so the arrow reads from where it was given; the photo and globe groups of `lib/controls.ts` are shared with a round's, and G drops a pin. Unit tests for clues, scoring, the reducer, totals and the best, and for the screen; e2e on desktop and phone plays a whole game of misses and finds with the keyboard, checks the clue, trail, totals and kept best, and finds the game in the Games menu)
- [x] Web: Name the country: one photo and four country names (three drawn from the same continent, so the choice is hard), tap the right one, endless until the first miss, with Atlas's pick from its own country probabilities, the reveal naming the place and its continent, and a best kept in the browser and in the Games menu (`web/src/lib/game/nameCountry.ts`: a reducer over a shuffled run; the wrong names come from `deck.countryPool`, the countries the globe draws grouped by continent, so none is a speck that gives itself away, and each photo's four are a pure function of the run's seed and the photo's id, so a re-render can't reshuffle them and a daily run can reuse them; dealt photos are those `deck.regions` covers, which leaves out the lone Antarctic photo, whose continent has no three other countries; Atlas picks the name it gave the most, from `belief` and `topCountries`, and sits out a photo it never guessed or where it gave none of the four anything. Unit tests cover the draw over every dealable photo of the real deck, the answer landing evenly in each slot, Atlas's pick, the run and the best; e2e on desktop and phone plays a run by tap and key, and a 320px phone keeps the header, names and answer on screen)

## Milestone 13 — Six dailies, and new ways to read a photo

Finish the daily set, then add quick games that ask something new of a photo, and a reason to
finish the whole day. Still the static site with no accounts: anything kept stays in the browser.

- [x] Web: today's Name the country: the day's photos and their four names from the UTC date, the same for everyone, one try a day, resumed after a reload and shared as counts only; `/name-country/daily`, linked from the free runs' header and on Today (`web/src/lib/game/nameDaily.ts`: `dailyNameSeed` is the run's seed, so it settles the shuffle and, through `nameSeed`, each photo's names; the next photo of a run still going is `order[streak]`, which the reducer's new `start.from` picks up; the day is kept under `whereabout:name-country-daily`, apart from the free runs' best. The header's way between the two runs sits beside Games and help, so the card with the share stays on a 320px phone)
- [x] Web: today's Hot and cold: five photos dealt from the UTC date, one try a day, resumed after a reload at the next photo, a share line of each photo's pins, and on Today (`web/src/lib/game/hotDaily.ts`: `dailyHotOrder` shuffles the deck's `streakIds` with its own seed; the day under `whereabout:hot-cold-daily` keeps the photos over and also the pins on the photo in play, written after every pin, because a reload that forgot a miss would hand back a pin with its clue already known. The reducer's `start.from` picks up at that pin, with its clue and numbered trail. Reading a day back checks a photo ends on its find or its third pin and rebuilds its score from the pins by `hotRound`, so stored numbers are never trusted. The share is points and one square a pin, 🟥 for a miss and 🟩 for the find, per photo. The header's way between the two games joins Games and help, and e2e checks it and the clue on a 320px phone)
- [x] Web: Line them up: four photos to put in order from west to east, by drag or by tap, scored by how many stand in place, with Atlas's order from its own guesses, a best kept in the browser and in the Games menu (`web/src/lib/game/lineUp.ts`: `dealRows` draws a row across continents; a place is judged by the longitude standing there, so photos within `TIE_DEGREES` are level either way round; `unsorted` turns a row dealt already in order. Five rows, a point a place, best under `whereabout:line-up-best`. `web/src/components/LineUp.tsx` moves tiles with CSS `order` rather than in the DOM, so a drag keeps its pointer capture; West is on top on a phone and left on a desktop; numbers swap from the keyboard, and any photo opens closer)
- [x] Web: Close-up: a tight crop of a photo and four country names; each wrong tap zooms out and costs points, so the fewer clues the better, five photos a game against Atlas, with a best kept in the browser and in the Games menu (`web/src/lib/game/closeUp.ts`: a reducer over the wrong names on a photo, 3, 2 or 1 points and none after the third; the names are Name the country's, and `atlasTries` orders them by what Atlas gave them, so the answer's place is what Atlas pays. It only saw whole photos and the screen says so. `closeUpCrop.ts`: `cropView` keeps one box and one transform for every stage, so each zoom is a single CSS transition, every crop fills the frame and the reveal fits the whole photo; `busiestFocus` opens on the window of a small copy with the most edges, through a summed-area table, so a crop isn't blank sky, and `seededFocus` is the fallback when CORS, an offline copy or the 1.5s wait says no. Real Commons CORS could not be checked from the build sandbox; the fallback path is tested. Unit tests for points, Atlas's order, the crop at every stage and shape, and the screen; e2e on desktop and phone plays a whole game, and checks a 320px phone)
- [x] Web: the full day: Today counts a streak of days with every daily game finished and shows the last weeks as a calendar, kept from the days each game already keeps (`web/src/lib/game/today.ts`: `dayTallies` reads each of the last 30 days back through `todayGames`, so nothing new is stored and days already played count at once; `fullDayStreak` counts up to today, or to yesterday while today can still be finished, and a run reaching the oldest day kept reads *30+* rather than guess, since the stores keep 30 days; `calendarWeeks` lays four weeks Monday first, UTC days like every deal. The share line gains *🔥 N full days in a row* once today is one of two or more. A Daily Five played later from its archive fills in its own day, because its score keeps no date of its own, and the page says so. Unit tests for the reading, the streak, its window and the weeks; e2e on desktop and phone seeds each game's own store and checks the run, the cells and a 320px phone)

## Milestone 14 — A daily for every game, and play it with a friend

Bring the last two quick games into the day, then give a run a life beyond one browser: a friend
can take on your exact game from a link, and the day's play earns something to collect. Still the
static site with no accounts: a link carries what a friend needs, anything kept stays in the browser.

- [x] Web: today's Line them up: five rows dealt from the UTC date, the same for everyone, one try a day, resumed after a reload at the next row, a share line of squares per row, and on Today; `/line-up/daily`, linked from the free games' header (`web/src/lib/game/lineDaily.ts`: `dailyLineRows` runs the free game's own `dealRows` on a generator seeded from the day; the day keeps each locked row under `whereabout:line-up-daily`, written as it locks, and the reducer's `start.results` picks up at the next row. An unlocked row isn't kept, as nothing about it has been shown. Reading back checks each row holds the same four photos throughout and rebuilds its points from the places marked right. A game added to Today now carries `since`, the first day it was dealt, and a day's tally counts only the games dealt that day (`DayTally.of`), so joining Today can't undo a run of full days played before it. Unit tests for the deal, the kept day, the share, resuming and the joining game; e2e on desktop and phone checks a fresh player's row, the fit at 320px, a reload on the reveal, the kept result, the share and Today)
- [x] Web: today's Close-up: five photos dealt from the UTC date, one try a day, a wrong name kept as it is tapped so a reload can't take it back, a share line of tries per photo, and on Today; `/close-up/daily`, linked from the free games' header (`web/src/lib/game/closeDaily.ts`: `dailyCloseSeed` is the game's seed, so it deals the five photos and, through `nameSeed`, each photo's four names; the day under `whereabout:close-up-daily` keeps the photos over and the wrong names on the photo in play, written on every tap, since a wider crop is a clue, and the reducer's `start.results` and `start.wrong` pick up at that very crop. A photo's result now keeps its wrong names, and reading back rebuilds its points from them and Atlas's from the answer's place in its order, so stored numbers are never trusted. The share is points and one square a try per photo, 🟥 a wrong name and 🟩 the find, and Atlas's points. Joins Today from 2026-11-07 with `since`; the joining-game tests now run for every game added later. Unit tests for the deal, the kept day and its junk, the share, resuming mid-photo and Today; e2e on desktop and phone checks a fresh player's deal, the fit at 320px, a reload after a wrong name and on the reveal, the kept result, the share and Today)
- [x] Web: challenge a friend to a Close-up: a link from the end of a free game that deals a friend the very same five crops and names, with your points on each to beat, carried entirely in the address (`web/src/lib/game/closeChallenge.ts`: a game is its five photos and its seed, which settles each photo's names through `nameSeed`, so `?challenge=<ids>_<seed in base 36>_<points>` is the whole game; the photos are named rather than re-dealt from the seed, so a link keeps dealing the same photos as the catalog grows. `parseCloseChallenge` takes only five different dealable photos, a 32-bit seed and points a photo can score, and a link cut short or naming photos no longer dealt says so over a fresh game. The friend's points show on every reveal and at the end, which says who won and offers *Send yours back*, answering their score. A challenge isn't counted as a best, since its photos may have been seen, and a fresh game drops the link from the address. Unit tests for the link, its junk, the message and the screen; e2e on desktop and phone plays a game, follows its link as a friend through the same photos and names, and sends a reply)
- [x] Web: challenge a friend to Line them up: the same five rows from a link, with your places right on each to beat (`web/src/lib/game/lineChallenge.ts`: `?challenge=<rows>_<points>`, rows split by `-` and photos by `.`, each row's photos in the order they were *dealt*, not as the sender locked them, so `unsorted` opens the friend's row exactly as the sender's opened and the link gives no order away. `parseLineChallenge` takes one to five rows of four different dealable photos, none twice, and a count of 0 to 4 per row; a link cut short or naming photos no longer dealt says so over a fresh game. The friend's count shows on every reveal and at the end, which says who won and offers *Send yours back*. A challenge isn't a best, and a fresh game drops the link from the address. Unit tests for the link, its junk, the message and the screen, including a free game's link reopening every row as it first opened; e2e on desktop and phone plays a game, follows its link as a friend through the same rows, and sends a reply)
- [x] Web: challenge a friend to Name the country: the same run from a link, with your streak to beat (`web/src/lib/game/nameChallenge.ts`: `?challenge=<ids>_<seed in base 36>_<streak>`, naming the photos the sender was shown, the miss included, so a link keeps dealing them as the catalog grows, and the seed settles each one's four names through `nameSeed`. `nameChallengeOrder` deals those photos first and then the rest of the deck shuffled by the same seed, so a friend past the sender's miss plays on rather than stopping at the number to beat. A link names at most 60 photos to stay sendable, and `parseNameChallenge` takes a streak only its photos could give: one short of them, all of them, or more from a full link. The reveal says when the friend's streak is beaten, the end says who won and offers *Send yours back*, and the cleared screen offers the link too. A challenge isn't a best, and a fresh run drops the link from the address. Unit tests for the link, its junk, the order, the message and the screen; e2e on desktop and phone plays a run, follows its link as a friend through the same photos and names and one past them, sends a reply, and checks both end buttons on a 320px phone)
- [x] Web: stamps: a page of stamps earned from what the browser already keeps (the record's badges, a continent cleared, a full day and a full week), each saying how it was earned and how close it is; `/stamps`, linked from Today and the results screen (`web/src/lib/stamps.ts`: `readStamps` reads the record (`playerRecord.ts`), the map's history (`playedMap.ts`) and Today's `dayTallies`, so nothing new is needed to earn one. A continent is cleared with a pin on a photo from every country the game deals there, the list settled at build time from the deck by `countriesByContinent`, and its last three countries are named. The days kept and the map are capped, so `keepStamps` writes each stamp under `whereabout:stamps` with the day it was first seen earned, and it stays once its proof ages out; one seen for the first time is marked *New*. `nextStamp` names the stamp nearest to done by share of its progress. The closest pin follows the player's units. Unit tests for every stamp, the kept store and its junk, and the next one up; e2e on desktop and phone seeds the map and a full day, checks the new stamps, a 320px phone, and that they stay after the map is forgotten)
- [x] Web: Atlas's day: a card on Today comparing you and Atlas across every daily game finished, game by game, and the share line says who took the day (`web/src/lib/game/today.ts`: each finished game now carries a `versus` of your tally and Atlas's in its own unit (right, points or in place), set only when Atlas played every photo or row you did, as `hotAtlasLine` already rules: a streak game's photos shown are the streak and the miss, so `atlasPlayed` must match it, and the points games need Atlas on all five. `atlasDay` counts the games each side took and calls the day on games won, not on summed points, since the units differ; `atlasDayWords` words it, and `todayShare` adds it after the games. The Daily Five keeps no score against Atlas, so it is listed without a call, as is a game Atlas sat part of out. `AtlasDayCard` in `web/src/components/Today.tsx` shows each call beside the two tallies. Unit tests for the calls, the count and the share; e2e checks the card and share on desktop and phone and that it fits the screen)
- [x] Web: stamps for beating Atlas: one per daily game, earned on a day you outscored Atlas at it, read from what each game keeps, with Atlas's day as the way to see how close you came (`web/src/lib/stamps.ts`: `DayTally` now carries each finished game's `versus`, filled by `dayTallies` from `todayGames`, so the stamps use exactly Atlas's day's rule (Atlas on every photo or row you played) and nothing new is stored. One stamp per `VERSUS_GAMES` (every daily but the Daily Five, whose score against Atlas isn't kept), wearing the game's icon; unearned, its note is the closest you came on the days kept, the smallest gap with a level day above any loss, worded in the game's own unit. Kept under `whereabout:stamps` like every stamp, so it stays after its day ages out. The group links to Atlas's day on Today. Unit tests for the stamps, the closest words, the tallies' calls and the page; e2e on desktop and phone seeds a win and a loss, checks the stamp, the note, a 320px phone and the way to Today)

## Milestone 15 — Take on a friend at every game

Every quick game gets a challenge link, so any run can be sent to a friend and answered: the same
photos, dealt the same way, with the sender's result shown photo by photo. Still the static site
with no accounts: the link carries the whole game, nothing is stored.

- [x] Web: challenge a friend to Hot and cold: the same five photos from a link, with your points and the pin that found each country shown after every photo, and the total to beat in the header (`web/src/lib/game/hotChallenge.ts`: `?challenge=<ids>_<points>_<found-on pins>`, each photo's points checked against its pin, at least that pin's bonus and at most the bonus plus a perfect closest pin, so a link only says what a game could give; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason and drops the link from the address; a challenge never touches the best. Unit tests for the link, its checks and the message; component tests play a linked game to the end and send one back; e2e on desktop and phone plays a game, sends it, and plays it as the friend in a clean browser)
- [x] Web: challenge a friend to Odd one out: the same quads from a link, in the same order and with the same three-of-a-kind, with the run to beat (`web/src/lib/game/oddChallenge.ts`: `?challenge=<quads>_<streak>_<miss>`, quads split by `-` and photos by `.`, each quad's photos in the places they were laid out. The answer isn't in the link: `quadOf` reads which photo is odd back from the deck's continents, so a link spoils nothing and four photos that no longer split three and one are turned away. `parseOddChallenge` takes up to 15 quads, a streak one short of them with the sender's wrong tap on the last (never the odd photo), or a full link that stops before the miss; a cut-short link or one whose photos have left the deck deals a fresh run with a one-line reason. `oddChallengeDealer` deals the linked quads first, then fresh quads keeping back every photo shown, so a friend past the miss plays on. On the quad that ended the sender's run, the friend sees *Friend's pick* on the photo they tapped; the end says who won and offers *Send yours back*. A challenge isn't a best, and a fresh run drops the link from the address. Unit tests for the link, its junk, the dealer and the words; component tests play a linked run past the miss and reply; e2e on desktop and phone plays a run, follows its link as a friend through the same quads and one past them, sends a reply, and checks both end buttons on a 320px phone)
- [x] Web: challenge a friend to Further North: the same pairs from a link, with the run to beat and where the sender's run ended (`web/src/lib/game/northChallenge.ts`: a run is a chain, pair `i` being photos `i` and `i + 1`, so `?challenge=<ids>_<seed in base 36>_<streak>` names the photos shown up to the pair that ended the run. Its pick there needs no room in the link: a wrong pick is never a tie, so it was the photo further south, and the friend sees *Friend's pick* on it once they have picked. `parseNorthChallenge` takes two to 60 different dealable photos and a streak they could give: two short (ended on a miss), one short (called every pair) or, from a full link, more, which shows no miss. `northChallengeOrder` deals the linked photos and then the rest of the deck shuffled by the seed, so a friend past the miss plays on. A cut-short link or one whose photos have left the deck deals a fresh run with a one-line reason; a challenge isn't a best, and a fresh run drops the link from the address. The cleared screen offers the link too. Unit tests for the link, its junk, the order and the words; component tests play a linked run past the miss, reply, and send a cleared run; e2e on desktop and phone plays a run, follows its link as a friend through the same pairs and past them, sends a reply, and checks both end buttons on a 320px phone)
- [x] Web: challenge a friend to Which way?: the same journey from a link, with the sender's stops to beat and the way they set off on the stop that ended it (`web/src/lib/game/wayChallenge.ts`: a journey is a chain, stop `i` setting off from photo `i` toward photo `i + 1`, and photos dealt again for making no fair question are already out of it, so `?challenge=<ids>_<seed in base 36>_<streak>_<point>` names exactly the photos shown up to the stop that ended the run. A wrong pick here could be any of six points, so unlike Further North it rides in the link, present exactly when the streak says the last stop was a miss. `parseWayChallenge` takes two to 60 different dealable photos and a streak they could give: two short with a point, one short without, or more from a full link. `wayChallengeOrder` deals the linked photos and then the rest of the deck shuffled by the seed, so a friend past the miss travels on. Once the friend has picked on that stop, the card says which way the sender set off and the dial rings it; `friendMissPick` shows nothing if a hand-edited point would have been right. A cut-short link or one whose photos have left the deck deals a fresh run with a one-line reason; a challenge isn't a best, and a fresh run drops the link from the address. The cleared screen offers the link too, and on a short phone the end card's two buttons stay pinned at its foot while its words scroll. Unit tests for the link, its junk, the order, the words and the friend's pick; component tests play a linked run past the miss, reply, and send a free run; e2e on desktop and phone plays a run, follows its link as a friend through the same stops and past them, sends a reply, and checks both end buttons on a 320px phone)
- [x] Web: challenge a friend to How far apart?: the same five pairs from a link, with the sender's guess on each shown on the slider after yours (`web/src/lib/game/farChallenge.ts`: `?challenge=<pairs>_<steps>`, pairs split by `-` and a pair's photos by `.`, then the slider step (0 to 400) the sender locked in on each. Points aren't in the link: an estimate's points follow from its step and the pair's true distance, read from the photos at each reveal, so the friend's score is worked out exactly as the player's and a link can't claim more than its estimates earn. `parseFarChallenge` takes five pairs of ten different dealable photos and five whole steps on the slider; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason. In a challenge the header keeps the friend's running score over the pairs revealed so far, and each reveal adds a *Friend* mark on the scale and a line with their estimate, verdict and points, shown only after the player's own is in; the end says who won and lists both scores on every pair, with *Send yours back*. A challenge isn't a best, and a fresh game drops the link from the address. Unit tests for the link, its junk, the step round trip, the scoring and the words; component tests play a linked game to the end, reply, set bad links aside and send a free game; e2e on desktop and phone plays a game, sends it, plays it as the friend in a clean browser, and checks a challenge reveal fits a 320px phone)

## Milestone 16 — Head to head on the globe

The map games join the challenges, and a challenge becomes something to keep and show: the games
that are played on the globe get a link a friend can answer, and a finished head-to-head can be
shared as a picture and looked back on. Still the static site with no accounts: the link carries
the game, anything kept stays in the browser.

- [x] Web: challenge a friend to Country Streak: the same run from a link, in the same order and from the same continent, with the streak to beat and the country the sender tapped on the photo that ended it (`web/src/lib/game/streakChallenge.ts`: `?challenge=<ids>_<seed in base 36>_<streak>[_<country>]` names the photos shown up to the one that ended the run; the tapped country (ISO alpha-2) rides in the link exactly when the streak says the last photo was a miss, and it's a wrong answer, so the link spoils nothing. A run dealt from one continent keeps `region=` beside it, and `streakChallengeOrder` deals the linked photos and then that continent's other photos shuffled by the seed, so a friend past the miss plays on. `parseStreakChallenge` takes one to 60 different dealable photos and a streak they could give; a cut-short link or one whose photos have left the deck deals a fresh run with a one-line reason. Once the friend has answered that photo, the card says what the sender tapped; `friendMissCountry` shows nothing if a hand-edited "miss" was the right country. A challenge never touches the best, a fresh run or another continent drops the link from the address, and the cleared screen offers the link too. Unit tests for the link, its junk, the order, the words and the friend's pick; component tests play a linked run past the miss, reply, set bad links aside and send free and cleared runs; e2e on desktop and phone plays a run, follows its link as a friend through the same photos and past them, sends a reply, and checks both end buttons on a 320px phone)
- [x] Web: challenge a friend to Survival: the same photos from a link, with the sender's health after each photo shown beside yours on the bar, and how far they got to beat (`web/src/lib/game/survivalChallenge.ts`: `?challenge=<ids>_<seed in base 36>_<health after each, base 36>_<survived>_<points>` names the photos the sender played, the one that emptied the bar last; the bar is checked to be one the game could draw (within 0 to 5,000, never more than one heal up, empty only at the end), and the count and points ones those photos could give. The reducer now keeps the health after each photo. `survivalChallengeOrder` deals the linked photos and then the rest of the deck shuffled by the seed, so a friend who outlasts the sender plays on; `friendHealthAt` gives the tick on the friend's bar and the "Friend" figure beside it, before each photo and after it. Photos survived decide it, then points. A run past 60 photos names its first 60 and the full count. A challenge never touches the best, a fresh run drops the link, and a cut-short link or one whose photos left the deck deals a fresh run with a one-line reason. Unit tests for the link, its junk, the order, the friend's bar and the words; component tests race a linked run past the friend, lose to one, set bad links aside and send a plain run's bar; e2e on desktop and phone plays a run out, follows its link as a friend through the same photos and their bar, sends a reply, and checks both end buttons on a 320px phone)
- [x] Web: challenge a friend to Blitz: the same five photos against the same clock, with the sender's points and seconds left on each photo shown at its reveal (`web/src/lib/game/challenge.ts`: a Blitz game's link is the five-photo challenge with a third part, `?challenge=<ids>_<scores>_t<seconds left on each>`, so plain links read exactly as before; `parseChallenge` takes five whole seconds from 0 to 30 after the `t`, and anything else is a cut-short link. Each Blitz round now keeps the whole seconds the ring showed as the guess went in (`RoundResult.secondsLeft`, 0 when the clock locked it in), and `challengeFrom` makes a Blitz challenge only when every round kept one. `isTimedMode` puts a friend's Blitz challenge on the same clock as a Blitz, including the clock kept through a reload; the header gives the score to beat and the 30 seconds a photo, each reveal says "Your friend scored 3,100 here with 12 seconds left", the results list each photo's time beside the friend's points, the reply carries the friend's own seconds back, the next game offered is a Blitz of their own, and a challenge never touches the best Blitz. Unit tests for the link, its junk, the reducer's seconds and the kept game; component tests send a Blitz's link with the seconds used, play a linked Blitz with a time-up and a reply, and set a bad clock aside; e2e on desktop and phone plays a Blitz, follows its link as a friend on the clock and checks the header fits)
- [x] Web: a head-to-head picture for the five-photo challenges (the classic game and Blitz): *Share head to head* at the end of a friend's challenge draws both results photo by photo, who took each and who took the game, and sends it with the reply link (`web/src/lib/headToHead.ts`: a game words its own results as a `HeadToHead` of rows (a label like "Photo 3" and the two results, with who took it), and `headToHeadLayout` lays any of them out on the share card's 1080px square and paints it with the card's `drawShareImage`, so the other games only build rows. Each row's winner is ringed in their colour, both on a tie; the results shrink together until the longest fits its column, and a game past 12 rows shows its first 11 and "+N more". `fivePhotoHeadToHead` calls each photo and the game on points, as the results screen does, and on a Blitz shows each side's seconds left beside the points. Only numbers and fixed words are drawn, with the page's host and path at the foot, never the challenge link's photo ids; where the picture is saved rather than shared, the reply text is copied too so the link isn't lost. Unit tests for the rows, the calls, the layout, the shrinking, the long-run cut and every catalog photo against the words drawn; a component test draws it at the end of a linked game; e2e on desktop and phone plays a friend's link, saves the picture, checks it is a 1080px PNG and that the reply link was copied)
- [x] Web: head-to-head pictures for Hot and cold and How far apart?: *Share head to head* at the end of a friend's challenge draws both games photo by photo or pair by pair, in their own units, and sends it with the reply link (`hotHeadToHead` in `web/src/lib/game/hotChallenge.ts` words each photo as points and the pin that found its country, "5,820 · pin 1" or "1,230 · not found"; `farHeadToHead` in `web/src/lib/game/farChallenge.ts` words each pair as points and how many times over or under, "820 · 1.6× over", never a distance, since the friend's points are worked out from their slider step against the true distance as the end screen does. Points call each row and the game. Drawing, sending and the notes under the button moved into `sendHeadToHead` and `HEAD_TO_HEAD_NOTE` in `web/src/lib/headToHead.ts`, shared with the five-photo summary, and `web/src/components/HeadToHeadButton.tsx` is the button the quick games share; the canvas stub the tests draw on is `web/src/test/canvas.ts`. Unit tests for both games' rows, calls and words; component tests draw each at the end of a linked game and check the reply link is copied; e2e on desktop and phone saves each as a 1080px PNG)
- [x] Web: head-to-head pictures for Close-up and Line them up, built from their own end screens in their own units (`closeHeadToHead` in `web/src/lib/game/closeChallenge.ts` words each photo as its points and the name that found it, "3 · 1st name", "1 · 3rd name" or "0 · not named"; the friend's are worked out from their points alone, since a photo's points say how many wrong names came first. `lineHeadToHead` in `web/src/lib/game/lineChallenge.ts` words each row as "3 of 4 in place", with totals out of the rows the game had, so a short game from a small catalog counts right. Points and photos in place call each row and the game, as the end screens do, and both use the shared `HeadToHeadButton`; never a photo id, place or country is drawn. Unit tests for both games' rows, calls, totals and the words drawn against the whole catalog; component tests draw each at the end of a linked game, check the reply link is copied and that a free game has no button; e2e on desktop and phone saves each as a 1080px PNG)
- [x] Web: head-to-head pictures for Odd one out, Further North and Which way?: both runs call by call, each call right, wrong or not reached, so the picture shows where each run ended (`runHeadToHead` in `web/src/lib/headToHead.ts` builds the rows from each side's streak and whether its miss is known: a call is ringed only where the runs split, a shared miss rings both, and the longer streak takes it, as the end screens say. A run past the picture's 12 rows folds each stretch of the same two results into one row, "Quads 1–14", so the picture still reaches both ends. `oddHeadToHead`, `northHeadToHead` and `wayHeadToHead` feed it from the finished run and the friend's link: a link that stops before its sender's miss, or a run that called every photo, shows no miss. The button sits beside *Send yours back* and shares its note; never a photo id, place, continent or heading is drawn. Unit tests for the rows, the calls, the folding and the words drawn against the whole catalog; component tests draw each at the end of a linked run and check the reply link is copied; e2e on desktop and phone saves each as a 1080px PNG)
- [x] Web: head-to-head pictures for Name the country and Country Streak: both runs photo by photo, right, wrong or not reached, with where each run ended (`nameHeadToHead` in `web/src/lib/game/nameChallenge.ts` and `streakHeadToHead` in `web/src/lib/game/streakChallenge.ts` feed the shared `runHeadToHead`: the player's run missed when it ended on the photo after its streak, the friend's when its link names one photo past the streak, so a run that named every photo, or a full link that stops before its sender's miss, shows none. The button sits beside *Send yours back* on the answer card, at the card's compact size, and shares its note; never a photo id, place, the right country or the country either side tapped is drawn. Unit tests for the rows, the calls, the folding and the words drawn against the whole catalog; component tests draw each at the end of a linked run, check the reply link is copied and that a free run has no button; e2e on desktop and phone saves each as a 1080px PNG)
- [x] Web: a head-to-head picture for Survival: each row a photo either of you reached, with the health left after it on both bars, and where each run ended (`survivalHeadToHead` in `web/src/lib/game/survivalChallenge.ts` words each photo as the health left after it, "3,200 left", "Out" on the photo that emptied the bar and a dash past where that run ended; past a full link's last photo, where the sender went on but the link doesn't say how their bar stood, it shows "…". The bar with more health left takes a photo, both on a photo that emptied both, and level bars are no one's. Photos survived decide the game and then points, as the end screen says, so the totals give photos survived, or points when both survived the same number. A run past 12 photos goes through the new `foldRowsAround` in `web/src/lib/headToHead.ts`: the first photo and both endings stay one by one, with as many photos near them as fit, and each stretch between folds into one row, "Photos 8–26", showing the bars after its last photo. The button sits beside *Send yours back* on the answer card and on the cleared screen; never a photo id, place or country is drawn. Unit tests for the rows, the calls, the totals, the cleared run, the long link, the folding and the words drawn against the whole catalog; component tests draw it at the end of a linked run, check the reply link is copied and that a plain run has no button; e2e on desktop and phone saves it as a 1080px PNG)
- [x] Web: head to head on Your map: every challenge answered from a link in this browser, won, lost or tied, by game, with a rematch link for each (`web/src/lib/challengeLog.ts`: an entry is kept as a friend's challenge ends, by `useKeepChallenge` in `web/src/components/HeadToHeadButton.tsx`, from the same `HeadToHead` its picture is drawn from, so every game that has a head to head, the five-photo summary included, is kept the same way and the list always agrees with the picture. An entry is the game, won, lost or tied, both totals in the game's own words ("12,400 pts", "3 in a row", "3,200 left"), the local day, the answered link as a same-site path and query, and the reply message with the player's own link. The answered link is the key: answering it again replaces its entry rather than counting twice. Capped at 60, newest kept; `parseChallengeLog` drops a malformed entry, and any link that isn't a path on this site, on its own. `web/src/components/HeadToHeadLog.tsx` on Your map gives the overall tally, then a card per game, the game answered most recently first, with its tally and each answer newest first: the result, both totals, the day, *Play theirs again* (the friend's link) and *Send a rematch* (shares or copies the reply). Shows nothing until a challenge has been answered. Unit tests for the link, the entry, replacing, the cap, the validator, the tallies and the grouping; component tests list and send a rematch, and the Odd one out and five-photo challenge tests check the kept entry; e2e on desktop and phone answers an Odd one out link, finds it on Your map, sends the rematch, checks a 320px phone doesn't scroll sideways and plays theirs again)

## Milestone 17 — Get better at the world

Turn what the browser already keeps into a way to improve: where a player reads photos worst,
what would have told two places apart, and whether they're getting closer. Still the static site
with no accounts: anything kept stays in the browser.

- [x] Web: your continents on Your map: how far off your pins land on each continent, with your weak spot and a game to practise it (`web/src/lib/continentForm.ts`: each continent's figure is the median distance of its pinned rounds from Your map's history, so one wild miss doesn't swamp it; a round with no pin is counted but not ranked. A continent is ranked after 5 pinned rounds, and `formExtremes` names the furthest (weak spot) and nearest (strong suit) once two ranked continents differ, a tie going to the one with more rounds. After ten pinned rounds, `lately` compares the newest five with the five before by median, within a tenth being "Holding steady". `practiceHref` links a five-photo continent game only where the deck can deal one, and `formBar` draws the median on a log bar from 10 km to 20,000 km. `web/src/components/ContinentForm.tsx` lists a row per continent in the player's units, with *Practise <continent>* on the weak spot. Unit tests for the median, the grouping, the ranking, the trend, the extremes, the link and the bar; component tests list, tag and link the rows, leave out a continent the deck can't deal, and show the trend in miles; e2e on a 320px phone seeds a history, finds the weak spot, checks nothing scrolls sideways and practises it)
- [x] Web: learn from a miss: at the reveal of a round where the pin landed in another country more than 2,000 km off, one line on a clue that tells the two places apart, from the true clues the reveal already shows and the same clues for the country pinned (driving side from `web/src/lib/drivingSides.ts`, then continent), never a made-up fact, and nothing when the two share every clue (`web/src/lib/missLesson.ts`: `missLessonFor` reads the pinned country with `countryAt`, the globe's own Natural Earth shapes, so a pin in the sea teaches nothing. The photo's side is the reveal's own real clue, the pinned country's comes from `drivingSideOf`; when they differ the line names both sides, "In Japan they drive on the left; in Brazil, where your pin landed, on the right.", otherwise it compares `continentOf` both, and two countries that share both say nothing. Names read mid-sentence with their article ("the United States", "the Faroe Islands"), and an unknown code says nothing. *Tell them apart* sits outside the phone fold; after a far miss a phone moves Atlas's one-line verdict into the fold to keep the card under half the screen. Unit tests for both clues, the threshold, the article, silence and a sweep of every catalog country and side against every tappable country, checking each line against the tables; component tests show the line outside the fold and stay quiet on a near miss, a home pin and the sea; e2e on desktop and phone plays a linked game with a road miss, a continent miss and a near miss)
- [x] Web: getting closer: Your map charts the median distance of your rounds week by week, from the day each round was kept, so a player sees their form over time, with the week's rounds on tap and nothing drawn until two weeks have rounds (`web/src/lib/weeklyForm.ts`: each round is filed under the Monday-start UTC week of the day Your map kept it, and a week's figure is the median of its pinned rounds, as on Your continents, a round with no pin counted but not measured. The chart shows the last 12 weeks up to the newest one played, quiet weeks kept as gaps so the time axis is honest, and draws nothing until two of those weeks have a median. The headline compares the newest charted week with the charted week before it, within a tenth being "Holding steady" (`trendOf`, now shared with `lib/continentForm.ts`). `web/src/components/WeeklyForm.tsx` draws a column per week on the same log scale as the continent bars, shorter being closer; each is a button named with its week, distance and pinned rounds, and tapping one opens its rounds newest first below, the newest week open to start, eight at a time until *Show all*. Unit tests for the week start across months and years, the medians, gaps, the 12-week window, the trend and the threshold; component tests chart, tap and list a week, read in miles and show a long week in part; e2e on desktop and phone seeds three weeks with a gap, checks the headline, taps an old week for its rounds and checks a 320px phone doesn't scroll sideways)
- [x] Web: countries you mix up: Name the country, Close-up and Country Streak keep which country you tapped for which (in the browser, capped), and Your map lists your most mixed-up pairs with how often, each with a link to practise (`web/src/lib/mixUps.ts`: every wrong name in Name the country, every name ruled out in Close-up and every miss in Country Streak keeps `{truth, picked}` as ISO alpha-2 codes, in free, daily and challenge runs alike, newest last and capped at 300 so the list follows recent play; a right answer, the sea or a code that isn't one keeps nothing, and `parseMixUps` drops anything malformed from storage. `mixUpPairs` counts each pair either way round, most often first and the more recent on a tie, the country more often the photo's named first, and `mixUpLine` says which way round it went ("You said South Korea for Japan twice, and Japan for South Korea once."), with mid-sentence articles. `practiceContinent` picks that country's continent, or the other's, only where Country Streak can deal a run (the same `streakRegions` the game uses), and `web/src/components/MixUps.tsx` on Your map lists the top five with *Country Streak in <continent>*. Shows nothing until a wrong country has been tapped. Unit tests for the log, cap, validator, pairs, ordering, words and continent; component tests list, link and cap the pairs and check each game keeps only its wrong taps; e2e on desktop and phone misses a Name the country photo, finds the pair on Your map at 320px without sideways scroll and follows the streak link)
- [x] Web: practise your mix-ups: a Name the country run dealt from photos in the countries you've mixed up most, offered beside the list, with its own best, so the pairs you confuse come up until you tell them apart (`web/src/lib/game/nameMixUps.ts`: `practicePartners` takes the top five pairs Your map lists and gives each country the ones it was mixed up with, most mixed-up first; `practiceIds` keeps the photos in those countries, and `practiceOrder` shuffles each country's photos and deals them a country at a time in a shuffled turn, so Japan's two dozen photos never crowd out South Korea's few. `practiceOptions` always offers a photo's partners among its four names, up to three, filling the rest from Name the country's usual `nameOptions` draw, pure in the run's seed. `/name-country/mix-ups` is Name the country with a `practice` prop: the page ships each dealable photo's country (`bundledPhotoCountries`, a few bytes a photo) so the browser deals without fetching records, the run is dealt afresh from the mix-ups on each start so a miss last run is in the next, its best is kept under its own key, and it offers no challenge, since the photos are this player's own. Fewer than three photos says so with a link to a free run. Your map offers *Practise your mix-ups* above the list once `practiceSize` reaches three photos, with how many and the practice best. Unit tests for the partners, the top-five cut, the photos, the size, the order's turns and seed, and the options' partners, fill and purity; component tests play a practice run to the end, miss into a new mix-up with its own best and no challenge, explain too few photos, and offer the link only with enough photos; e2e on desktop and phone opens it from Your map, checks every photo offers its partner, misses into the partner and finds the miss and the best on Your map)

## Milestone 18 — Polished for every player

Make the game as good to use as it is to play, for everyone: checked by machine on every screen,
comfortable in any light and colour vision, and quick on a phone. Still the static site with no
accounts: anything kept stays in the browser.

- [x] Web: every screen passes an accessibility audit: axe-core checks each page's first screen, a whole classic game (round, hint, help sheet, Games menu, reveal, results, then Your map, Today and Stamps with the game kept) and each quick game's first reveal against WCAG 2.2 A and AA and axe's best practices, on the desktop and phone projects, and fails on any problem (`web/e2e/a11y.spec.ts`, reduced motion so a fade is never read mid-way). What it found is fixed: buttons whose spoken name left out the words on them (the hint button, the km/mi switch, the Which way? compass, Further North's photo buttons, the Daily Five calendar, the results' rounds) now start with those words, for voice control; photo credits and postcard links are 24 px tall; the results' tour globe is `inert` rather than hidden with focusable parts inside; Your map's globe is a group, not an image, around MapLibre's controls; map credits are underlined; and the Atlas page's wide tables take focus so a keyboard can scroll them
- [x] Fix: on a phone, a reveal with both a friend's line and a miss lesson ("Tell them apart") grows past half the screen, so `game.spec.ts`'s Blitz challenge test fails whenever its random photos and keyboard pin produce a lesson (seen 2026-11-12: card 470 px on a 839 px Pixel 7); keep the answer in view, for example by folding the lesson and the friend's line into one short block (`web/src/lib/missLesson.ts` now gives each lesson a `short` form, "Japan drives on the left, Chad on the right.", and `web/src/components/RevealCard.tsx` has `friendShort` and `firstTryShort`, "Your friend: 2,500, 12s left. They got closer."; when a challenge or rematch round also teaches from a miss, a phone shows the two as one `reveal-brief` block and moves the photo's postcard into the *How Atlas guessed* fold, while wider screens keep the full lines. Unit tests for the short forms across every catalog country against every tappable one; component tests for the block, the hidden full lines, the folded postcard and no block without a lesson or a score; the far-miss e2e now plays its challenge link on a Pixel 7 and checks the card stays under half the screen, measured at 391 px with a two-line place name where it was 435 px)
- [x] Web: colour-blind safe closeness: every place a distance band is shown by colour (Your map's dots and legend, the share squares, the head-to-head pictures, the Daily Five calendar) also carries a shape or label, and the palette is checked in a unit test to stay distinguishable under simulated protanopia, deuteranopia and tritanopia (`web/src/lib/closenessMarks.ts` gives each band a shape, closest first: circle, diamond, triangle, cross, as plain geometry that `components/ClosenessMark.tsx` draws as SVG, the share picture paints on its canvas and `markImage` rasterises, with no canvas, into the pixels a MapLibre symbol layer takes. Your map's globe now draws a shaped mark per round instead of a dot, and its legend and rounds list carry the same shapes; the share picture puts its band's shape on each tile above the round's number and keys its legend by shape; the results screen's share-card preview shows the shape under each square. `web/src/lib/colorVision.ts` simulates protanopia, deuteranopia and tritanopia (Machado et al. 2009, full severity) and measures in OKLab; every pair of each palette must stay at least 0.10 apart for all three and typical vision, and 3:1 against what it sits on. That moved two colours: Your map's far band was a grey that read as the near band's pink without red-green vision (now periwinkle), and the picture's yellow and orange tiles were too close (now a paler yellow, a deeper orange and a crimson). The head-to-head pictures already mark a row's winner with an outlined pill and the words *You* and *Friend*, and both day calendars show numbers, so neither leans on colour. Unit tests for the simulation, the contrast, the shapes' geometry, distances, pixels and silhouettes and both palettes; component tests for the globe's images and layer, the legend's and list's shapes; the picture's tests check each tile's and legend's shape and that marks paint between tiles and words)
- [x] Web: the text share card in colour-blind safe squares: the emoji squares a text share sends are colour alone, and 🟩 and 🟥 meet without red-green vision; offer a high-contrast set (for example 🟦 for the closest band) kept in the browser, with the results screen's preview and legend following it (`web/src/lib/squares.ts`: every share line is still built in the classic set, 🟩 🟨 🟧 🟥, and `sendShare` swaps it into the player's set as it goes out, so every game's share follows one choice without knowing about it; the colour-blind safe set is 🟦 🟨 🟧 🟥, green to blue only, so a right answer, a near band and a miss keep their meaning. Measured with Twemoji's fills, the classic 🟩 and 🟥 are 0.100 apart in OKLab under simulated deuteranopia, no further than the 0.10 line `lib/colorVision.ts` holds palettes to, and the safe set's closest pair is 0.119 across all three simulations and typical vision. A *Squares* switch (`components/SquaresSwitch.tsx`, kept under `whereabout:squares` and followed across tabs) sits under the results screen's preview, whose squares and legend follow it, and under every daily's share button, but not Today's, whose line has no squares. Unit tests for the sets' separation, the swap across the classic card and the quick games' run squares, keeping the choice with blocked storage, and `sendShare` by share sheet and clipboard; component tests for the switch across components and tabs and for the results preview, legend and the text it copies)
- [x] Web: a light theme for the pages: the site follows the system's light or dark setting, with a switch kept in the browser; the night-chart colours become CSS variables with a daylight set, and the axe audit runs in both (`web/src/lib/theme.ts`: `THEME_SCRIPT` runs in the page's `<head>` and sets `data-theme` from `whereabout:theme` before the first paint, and follows another tab's pick; following the system sets nothing, so `globals.css`'s `prefers-color-scheme` block decides. The daylight set redefines the eight tokens, so every Tailwind class follows without a change: the accents darken to read as text on a pale page and words on an accent turn pale with them, each pairing checked at 4.5:1 in `theme.test.ts`. The browser bar's `theme-color` follows too. *Colours* (`components/ThemeSwitch.tsx`: Auto, Light, Dark) sits at the foot of the Games menu, which now opens on the page's body so it takes the page's colours over any screen. The globe stages, every globe and the quick games' photo tiles keep the night chart (`.wb-stage`, `.globe`, `.wb-night`). Unit tests for reading, keeping, applying, the head script and blocked storage; component tests for the switch across components and tabs and the menu outside the stage; `e2e/theme.spec.ts` picks light on a dark device, checks it is set before the page's scripts run, kept across pages and undone by Auto, and on a light device follows it with the stage still night; `e2e/a11y.spec.ts` audits every screen in both)
- [x] Web: the globe by day: on a light page the game's globe is a daylight chart (sea, land, borders, graticule, sky), with the pins, arcs, heatmap and Country Streak's countries in daylight marks checked against both seas, repainted in place when the theme changes mid-game, in the five-round game, Survival, Country Streak, Hot and cold and pass and play (`web/src/lib/basemap.ts`: `GLOBE_PALETTES` holds the night and day charts and `buildGlobeStyle`, `countryMarkPaint`, `revealLineColor` and `globeSky` take the light; `globePaint` lists every chart colour the style sets, so a live repaint matches a fresh load, which a unit test holds. By day the sea is `#a9cfdc`, the land paper `#f3eedd`, and the player, Atlas and the answer are a deep crimson, a deep sea blue and an ochre, each 3:1 against sea and land and each pair at least `MIN_SEPARATION` apart under simulated protanopia, deuteranopia and tritanopia; the page's own daylight accents, darkened for the sea, put Atlas's teal and the answer's gold 0.087 apart without red vision, so the globe has its own. `lib/useTheme.ts`'s `useColorScheme` gives the scheme on screen, the pick or the device's, followed live; `Globe.tsx` builds the map in it and, after a change, repaints sea, land, borders, graticule, sky, heatmap, arcs and marks on the same map, so the camera, pins and reveal stay. `.globe[data-light="day"]` in `globals.css` gives the pins, credits and the status line over the map their daylight colours. Unit tests for both styles, the repaint list, the arcs and marks, the contrast and the separation; component tests load by day on a light device, repaint for Light, Dark and the device turning light, keep the pin and mark Country Streak's countries by day; `e2e/theme.spec.ts` measures the globe's canvas pale on a light device, switches to Dark mid-game with a pin down and back to Auto, and the axe audit passes in both themes)
- [x] Web: the globe stages by day: the stage panels, header gradient, globe frame and reveal card follow the light theme around the daylight globe, with the words over the photo keeping a dark scrim, checked by the axe audit in both themes (`web/src/app/globals.css`: the daylight set now also lands on `.wb-stage`, so on a light page the five-round game, Survival, Country Streak, Hot and cold and pass and play take it on the globe's panel, the reveal card and the frame, whose edge and shadow became `--color-graticule` and `--wb-shadow`. The night set stays on the stage's photo with its credit, zoom and intro card, on the header while the photo shows and, at 768 px and up, on the guess bar that floats over the photo. The header's scrim is mixed from `--color-ocean-deep`, so it is the night ink over the photo and a pale fade over the daylight globe at the reveal. A unit test holds every night copy to the `@theme` set and the stage selectors to the day blocks; `e2e/theme.spec.ts` plays a round on a light device on desktop and phone, reading the stage, frame, header, photo buttons, guess bar and reveal card, then switches to Dark at the reveal; `e2e/a11y.spec.ts` now also audits Hot and cold after its first pin, in both themes)
- [x] Web: Your map and the results tour by day: the same daylight chart for Your map's globe and the summary's tour, with the closeness marks' palette rechecked against the day sea and land (`components/PlayedMap.tsx` and `components/GameTour.tsx` follow `useColorScheme` like the game's globe: each builds in the page's chart and, on a switch from Colours or the device, repaints in place with `globePaint` and `globeSky`, so the tour keeps flying from the stop it was on and Your map keeps its marks and camera. Your map swaps its four band marks with `updateImage` and its ring with the daylight ink, and its legend and list take `DAY_BAND_COLORS`, ochre `#8d5e03`, teal `#0f7787`, crimson `#850028` and indigo `#2514a4` with a pale edge, since the night bands are bright fills that vanish on paper land; the tour's arcs and dots take `revealLineColor` and its answer pins and credits the globe's daylight tokens through `data-light`. Component tests build by day, repaint in place for Light and Dark without rebuilding and keep the tour's stop; the daylight bands are checked at 3:1 on the day sea, land, edge and page and at least 0.10 apart in OKLab for every kind of colour vision; e2e on desktop and phone reads Your map's globe from a screenshot, pale on a light device and dark once the device turns dark with the page open, with its marks kept)
- [x] Web: the first photo sooner on a phone: the round's first photo is preloaded at the width the phone will ask for and the globe's script loads after it, measured by a Playwright test of when the photo is on screen on an emulated slow phone network (the number reported from the run, not promised) (`web/src/lib/photoSources.ts`'s `photoPreload` gives the same candidates and `sizes` as `PhotoViewer`'s `<img>`, which now asks at `fetchPriority="high"`; `components/Game.tsx` calls React's `preload` for the game's first photo (or a resumed game's next) the moment its record arrives, before the round is set up. `components/Globe.tsx` takes a `hold` prop, latched once released, and sets the `whereabout:globe-load` performance mark as it starts fetching MapLibre; the five-round game holds it until the first photo is on screen or fails, the game fails to load, or `GLOBE_HOLD_MS` (6 s) passes. `e2e/first-photo.spec.ts` serves photos from a local server shaped like Commons thumbnails, padded to 300 KB, throttles a Pixel 7 to 1.6 Mbit/s down, 750 kbit/s up and 150 ms with the DevTools protocol, and checks the phone fetched the 1280px photo once and asked for MapLibre only after it arrived, reporting the time: on two runs on this 2-core machine, against the uncompressed e2e server, the photo was on screen at 7.6 s, where the same test against the build before this change measured 9.2 s. Unit tests for the preload; component tests for the held globe, the preload link, the photo releasing the globe, the cap and a failed load)
- [x] Web: bigger text without breaking: every game screen still fits and keeps its buttons on screen at 200% text size on a 320 px phone, checked by the end-to-end suite, with whatever overflows fixed (the classic game is the hardest screen, with its photo, floating header and corner globe all stacked over one viewport; at the browser's own larger text sizes the header grew until it covered the whole photo and its controls, the pin's coordinates, and the Guess button all ran off the edges. `src/app/globals.css` now carries a `.wb-stage-flow` block, guarded by `@media (max-width: 17.5em), (orientation: portrait) and (max-width: 47.99em) and (max-height: 26em)` so it is measured in the browser's *own* text size, not device pixels — it holds from about 115% text on a 320px phone and never at the default size. In that mode the stage becomes a scrolling column: the photo leads at 50dvh, the header drops out of `position: absolute` to sit below it on solid ground, then the globe at 60dvh; the globe panel becomes `display: contents` so the guess bar, now `position: sticky; bottom: 0`, keeps Guess here pinned to the foot of the screen through the scroll. The wordmark and round dots are capped so the round and score stay beside the logo, the globe's own zoom buttons keep a 40px target instead of growing with the surrounding text, the pin's coordinates wrap short of them, and `scroll-padding-bottom` keeps anything focused clear of the pinned bar. `e2e/big-text.spec.ts` drives Chrome's own font-size setting (`Page.setFontSizes`) to 200% on a 320px Pixel 7 and asserts the three-band stacking order, no sideways scroll, every header and guess-bar control on screen and non-overlapping, none hidden under the pinned bar, the globe buttons icon-sized, the Games menu still opening, and a full round played with Guess here in reach at both ends; a second test confirms the default size still floats the header over the photo. Applied to the classic game for now (Survival, Country Streak, Hot and cold and pass and play keep the absolute header until their guess bars are moved to opt in the same way))

## Milestone 19 — Read the clues

Quick games that drill one clue at a time, the clues the reveal already teaches (driving side and
climate from `data/labels/concept_labels.csv`), so a player learns to read a photo, not just pin it.
Each is quick with a thumb and plays against Atlas's own read of the same clue. Still the static
site with no accounts: anything kept stays in the browser.

- [x] Web: Left or right?: one photo, call the side of the road they drive on where it was taken by tapping a side, swiping the photo or pressing ← or →, endless until the first miss, with Atlas's call beside yours and a best kept in the browser; `/left-right`, in the Games menu and on the results screen (`web/src/lib/game/leftRight.ts`: the truth is the photo's own driving-side label, so a photo with no road still has an answer read from the country. About three in four catalog photos are right-hand traffic, so `leftRightOrder` shuffles the left and right piles and draws each photo from one by a fair coin until either runs out, pure in the seed, and always calling one side is a coin flip. Atlas's call is `atlasDrivingSide` in `web/src/lib/trueClues.ts`, now shared with the reveal's real clues: its "Drives on the …" clue, else the side of the country it gave most. The page ships each photo's side (`bundledDrivingSides`) so the run is dealt without fetching records. `web/src/components/LeftRight.tsx` follows a drag on the photo, which tilts toward the side and calls it past a quarter of its width (at most 140 px), springing back short of that, and leaves vertical drags to the page. Unit tests for the deal's evenness, purity and end, the reducer, the words, Atlas's read and the best; component tests play by tap, key and swipe, a short swipe that springs back, Atlas's two kinds of read and too few photos; e2e on desktop and phone calls by tap and swipe, misses, finds the best in the Games menu, checks every listed key and fits a 320px phone)
- [x] Web: today's Left or right?: a daily run dealt from the UTC date with the same even deal, one try a day, resumed after a reload and shared as counts only, and on Today (`web/src/lib/game/sideDaily.ts`: `dailySideOrder` is the free runs' own `leftRightOrder` on the seed `whereabout:left-right:<day>`, so the left and right piles are still drawn by a fair coin and everyone on a day is dealt the same photos; the run is kept under `whereabout:left-right-daily` after every call through the shared per-day store (`dailyRuns.ts`), and the reducer's new `start.from` picks a reload up at the photo after the last right call, with Atlas's tally. A finished day shows its result, the share and the time to the next run, and never touches the free runs' best; `sideDailyShare` is the day, a green square per right call and a red one for the miss (a flag when every photo was called) and Atlas's tally, with the page's bare address, naming no photo. `/left-right/daily` is linked from the free runs' header and back, and Today lists it from 2026-11-13 (`since`, so earlier full days stay full), which also gives it a Beat Atlas stamp. Unit tests for the deal, its seed and evenness on the bundled photos, the kept days, the share line, resuming, and Today's reading of it; component tests resume after a remount, end on a miss with the share, show a finished day and clear a whole day; e2e on desktop and phone checks a fresh player gets the same photo, resumes after a reload, misses, reloads to the result, copies the share line and finds the day done on Today, and the axe audit covers the new page)
- [x] Web: challenge a friend to Left or right?: the same photos from a link, with the run to beat and the side the sender called on the photo that ended it, and its head-to-head picture (`web/src/lib/game/sideChallenge.ts`: `?challenge=<ids>_<seed in base 36>_<streak>` names the photos shown up to the one that ended the run. With only two sides, the sender's wrong call there needs no room in the link: it was the side they don't drive on, so `friendMissCall` reads it back from the photo's own label once the friend has called it, and the link names no place or side. `parseSideChallenge` takes one to 60 different dealable photos (an own key of the bundled side map, so `constructor` is no photo) and a streak they could give: one short (ended on a miss), all of them (called every photo) or, from a full link, more. `sideChallengeOrder` deals the linked photos and then the photos left through the free runs' own even deal on the same seed, so a friend past the miss plays on and always calling one side is still a coin flip. The reveal says when the friend's streak is beaten, the end says who won and offers *Send yours back* and *Share head to head* (kept on Your map), and the cleared screen offers the link too; today's run never offers one. A cut-short link or one whose photos have left the deck deals a fresh run with a one-line reason; a challenge isn't a best, and a fresh run drops the link from the address. Unit tests for the link, its junk, the order on the bundled photos, the friend's call, the words and the head to head; component tests play a linked run past the miss, reply, draw the picture, set bad links aside and send free and cleared runs; e2e on desktop and phone plays a run, follows its link as a friend through the same photos and past them, sends a reply and the 1080px picture, and checks both end buttons on a 320px phone)
- [x] Web: Which climate?: one photo and the five Köppen groups (tropical, arid, temperate, continental, polar), five photos a game scored against Atlas's climate read, the answer showing where the place sits on a climate band, with a best kept in the browser and in the Games menu (`/which-climate`; `web/src/lib/game/whichClimate.ts`: the truth is the photo's own Köppen group label. The catalog leans temperate and continental with only a few polar photos, so `dealClimate` shuffles each group's pile and draws each of the five photos from a group picked by a fair die over the groups with photos left, pure in the seed, so always naming one group scores about a fifth; it deals nothing when the photos can't fill a game from two groups. Atlas's call is `atlasClimateGroup` in `web/src/lib/trueClues.ts`, now shared with the reveal's real clues: its first climate clue read as a Köppen group, and no point on a photo where it said nothing about the climate. The page ships each photo's group (`bundledClimateGroups`). `web/src/components/WhichClimate.tsx` takes a tap or 1 to 5; the answer card says what the group means, the place and its latitude, and lights the place's group on a band of all five with *You* and *Atlas* written under their calls, so it reads without colour, the names breaking at soft hyphens on a 320px phone. The end lists the five calls and who took the game; only a whole game counts as a best, shown in the Games menu and on the results screen. Unit tests for the deal's evenness and purity on a lopsided deck and on the bundled photos, the reducer, the words, Atlas's read and the best; component tests for the deal, the band, a keyed game to the end with its best, Atlas's silence and too few photos; e2e on desktop and phone plays a whole game by tap with every button and the answer card on screen, checks the best after a reload and in the Games menu, every key in the controls sheet, the Games button at 360px and axe on the first screen and the first reveal)
- [x] Web: your clue reading on Your map: how often you've read the road and the climate right in the clue games, against Atlas on the same photos, from what those games keep in this browser (`web/src/lib/game/quickRecord.ts` now records Left or right? and Which climate? alongside Further North and Odd one out: each call of a free run, a Left or right? challenge included, is tallied as it is made under `whereabout:quick-record` (`recordFreeRound`), so leaving mid-run still counts it, and today's Left or right? runs are read back from the days kept under `whereabout:left-right-daily`, never counted twice; Which climate? has no daily. Atlas is judged on the same photos with the reads the games already score it on (`atlasDrivingSide`, `atlasClimateGroup`), and sits out a photo it said nothing about, so each side's rate is over its own photos. Until now the clue games kept only a best, so the record starts with the first call played after this change. `components/QuickRecord.tsx` shows a *Your clue reading* section above the quick games, a card each for the road and the climate in photos, with *Today's run* only where there is a daily, each section shown once one of its games has been played. Unit tests for the new games' tallies, the road's daily and the climate's lack of one, the split and the words in photos; component tests count a free run's calls with Atlas's reads, a new run, nothing from today's run and a whole climate game, and show the section apart from the quick games; e2e on desktop and phone plays a Which climate? game and finds its photos and Atlas's score on Your map)

## Milestone 20 — The clue games, every day and with friends

Give the clue games what the other quick games already have: a daily, a link to challenge a
friend, practice at what you misread and stamps to earn, then a game that mixes the clues. Still
the static site with no accounts: anything kept stays in the browser.

- [x] Web: today's Which climate?: five photos a day dealt from the UTC date with the free games' even deal, one try a day, each call kept as it is made so a reload picks up at the next photo, shared as a score and a square a photo, on Today and in Your map's clue reading (`web/src/lib/game/climateDaily.ts`: `dailyClimateOrder` is `dealClimate` on the seed `whereabout:which-climate:<day>`. A day keeps each call whole (your group, the truth and Atlas's read) under `whereabout:which-climate-daily` through the shared per-day store, and is read back only in that shape, with right or wrong worked out from the groups rather than trusted from storage. The reducer's `start.from` picks a reload up after the calls kept; a day whose five are called shows its result, the share and each call instead of dealing again. Today lists it from 2026-11-14, the next UTC day, so a day already played in full isn't left a game short, and that gives it a Beat Atlas stamp; `quickRecord.ts` counts the days kept call by call as the climate's daily record. Unit tests for the deal, the kept days and the share; component tests play a day across a reload to the share and open a finished day; e2e on desktop and phone plays the day across reloads, checks the deal is the same in a clean browser, and shares it; the a11y audit covers `/which-climate/daily`)
- [x] Web: challenge a friend to Which climate?: the same five photos from a link, with your score to beat and your call on each photo shown once the friend has called it, a head-to-head picture at the end, and *Send yours back* (`web/src/lib/game/climateChallenge.ts`: `?challenge=<five ids>_<five letters>` names the photos in the order shown and the sender's call on each as Köppen's own letter, A tropical to E polar. The score to beat is not in the link: `climateChallengeScore` counts the calls that match each photo's own label, so a link can't claim a score its calls didn't earn. `parseClimateChallenge` takes exactly five different dealable photos (own keys of the bundled groups) and five letters A to E; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason. `components/WhichClimate.tsx` deals the linked five, and only once the friend has called a photo does the answer card say what the sender called and mark it *Friend* on the climate band beside *You* and *Atlas*, with the sender's running score; the end lists each call beside the sender's and who won, offers *Send yours back* and *Share head to head* (right or wrong on each photo, kept on Your map), and a whole free game offers *Challenge a friend*. A challenge never counts as a best, today's game never offers one, and a fresh game drops the link from the address. Unit tests for the link, its junk, the score from labels, the words and the head to head against the catalog; component tests play a linked game to the reply and the picture, set bad links aside and send a free game; e2e on desktop and phone plays a game, follows its link as a friend through the same five with the sender's calls shown after theirs, sends a reply and the 1080px picture, and checks the end's buttons on a 320px phone)
- [x] Web: your climate mix-ups: Which climate? keeps which group you called for which (free games and days), Your clue reading lists the climates you misread most and as what, with a practice game dealt from photos of those climates (`web/src/lib/game/climateMixUps.ts`: every free call, a challenge or practice game included, is kept whole as it is made (the photo's group and the one named) under `whereabout:climate-calls`, newest last and capped at 300, so the list follows recent play; today's games are read back from the days `climateDaily.ts` already keeps, and the daily screen never writes to the log, so no call is counted twice. `climateMisreads` ranks the climates called wrong by misses, then miss rate, then Köppen's order, each with what it was called instead. The practice game is the free game's own even deal over only the top two misreads and the climate each was taken for most, so a misread climate comes up beside the one it was called and always naming one of them is still a guess; it is offered only when those climates hold five photos from two of them, keeps its own best (`whereabout:which-climate-mix-ups-best`), sends no challenge and is dealt afresh from the log each game. `components/ClimateMixUps.tsx` sits under *Your clue reading* on Your map, and `/which-climate/mix-ups` plays it. Unit tests for the log, its junk and cap, days added once, the ranking and its ties, the words, the practice climates, the deal's purity and evenness and every bundled pair; component tests keep a free game's calls and none of today's, play a practice game to its own best, and show its empty and too-few screens and the list with its offer; e2e on desktop and phone misreads a game, finds the climates on Your map within the screen, practises them with every photo from the named climates, and sees the practice best; the a11y audit covers `/which-climate/mix-ups`)
- [x] Web: clue stamps: a road reader stamp for a Left or right? run of 10, a climate reader for five of five at Which climate?, and one for reading each clue better than Atlas over at least 30 photos, from what the browser already keeps (`web/src/lib/stamps.ts`: a fifth group, *Reading the clues*, on `/stamps`. `loadClueSources` reads what the clue games already keep: the longest Left or right? run is the free best or any day's run kept under `whereabout:left-right-daily` (a challenge run is not a best, so it doesn't count), and the climate reader's five of five comes from the free best or a whole day of today's Which climate?; a practice game of your mix-ups keeps its own best and is dealt from fewer climates, so it is left out. The two Atlas stamps read Your map's clue reading (`loadQuickRecord`, free and daily together): earned once you and Atlas have each read at least 30 photos of that clue and your whole-percent rate is ahead of Atlas's, the same rates Your map shows. Short of 30 the progress counts photos read with Atlas and the note gives both rates so far; past 30 and not ahead there is no progress bar, so it is never named *Next up*, only the gap to close. Like every stamp, each is kept from the day it is first seen earned. Unit tests for every threshold (a run of nine and ten, four and five of five, a lead over 29 and 30 photos, level and behind), the stored sources in a fresh and a played browser with an unfinished day left out; component tests earn the reader stamps from storage with the Atlas notes and the group's links; e2e on desktop and phone earns them from seeded storage, reads the progress and notes, fits a 320px phone and follows the link to Left or right?)
- [x] Web: Clue mix: one endless quick game that asks a different clue of each photo in turn (the side of the road, the climate or the continent), until the first miss, with Atlas's read beside yours and a best kept in the browser (`/clue-mix`; `web/src/lib/game/clueMix.ts`: the truths are the photo's own driving-side and Köppen labels and the continent of its catalog country (`continentOf`), shipped as three small maps (`bundledContinents` joins the existing two). `dealClueMix` fixes each step's clue by its place in the road, climate, continent cycle, draws its answer by a fair die over that clue's answers with unused photos left, then the next unused photo from that answer's shuffled pile (read heads skip photos another clue has dealt, so a deal is linear), pure in the seed; a photo is dealt once a run, and the run is cleared before a step whose clue has fewer than two answers left. Atlas's reads are the ones the other games score: `atlasDrivingSide`, `atlasClimateGroup` and the continent of its most likely country, sitting out a step it said nothing about. `components/ClueMix.tsx` shows the cycle as three chips with the current one marked, the question over its buttons (two sides, five climates, the continents the deck holds), takes ← → for the road and 1 to 7 for the rest, and the answer card names the next clue. It is a new card in the Games menu and on the results screen with its best. Unit tests for the cycle, purity, the even deal on a lopsided deck, the end, the bundled deck, Atlas's reads, the reducer, the words and the best; component tests play through all three clues by tap and key, end on a miss and show the empty deck; e2e on desktop and phone plays four clues to a miss with every button on screen, keeps the best across a reload and in the Games menu, fits a 320px phone, presses every listed key, and the axe audit covers the page and its first reveal)

## Milestone 21 — Clue mix for every day, and a new clue to read

Clue mix gets what the single-clue games have (a daily, a link to challenge a friend, a place on
Your clue reading), and the clue games get a fourth clue: what covers the ground where the photo
was taken, from the land cover label `data/labels/concept_labels.csv` already holds. Still the
static site with no accounts: anything kept stays in the browser.

- [x] Web: today's Clue mix: one run a day dealt from the UTC date with the free runs' even deal, one try a day, kept after every call so a reload picks up at the next clue, on Today from 2026-11-15, and shared as counts only with the run's squares three to a row under the road, climate and continent marks, so a friend sees which clue ended it (`web/src/lib/game/clueDaily.ts`: `dailyClueOrder` is `dealClueMix` on the day's own seed; a step's clue is fixed by its place in the cycle, so the streak alone says where a run stands and which clue ended it)
- [x] Web: challenge a friend to Clue mix: the same steps from a link, with the run to beat and the answer the sender gave on the step that ended it, shown once the friend has called that step, a head-to-head picture and *Send yours back* (`web/src/lib/game/clueChallenge.ts`: `?challenge=<ids>_<seed>_<streak>[_<miss>]`, each photo's clue read from its place in the cycle; the miss is the sender's wrong answer as a short code for that step's clue, refused when it names no answer to that clue or the photo's own; `dealClueMix` takes the named photos to skip and starts the cycle after them, so a friend past the miss plays on from the seed, and a fresh deal is unchanged. Unit tests for the codes, parse and round trip, the friend's order, the link a run makes, the words and the head to head; component tests play a link to a win, see the friend's answer only on its step, send one back and draw the picture; e2e on desktop and phone sends a link, plays it as a friend, sends one back and keeps the head to head, and fits the end card on a 320px phone)
- [x] Web: Clue mix on Your clue reading: how often you read the continent right in Clue mix, beside the road and the climate, against Atlas on the same photos, with Clue mix's runs counted in the road and climate figures (`web/src/lib/game/quickRecord.ts`: Clue mix is tallied a clue at a time (`clue-mix-road`, `clue-mix-climate`, `clue-mix-continent`) as each call is made, a challenge included, the first step of each clue starting a run in that clue's tally; `clueReading` adds each clue up over the games that ask it (`CLUE_SOURCES`), and the clue stamps now read the same figures. Today's Clue mix keeps Atlas's call on each step as `reads` (`r`, `w` or `-`) beside the run (`clueDaily.ts`), read back only when it is a call per step adding up to Atlas's tally, so `clueDayTallies` splits a day by each step's place in the cycle; days kept before this change count your calls, with Atlas sitting them out. `components/QuickRecord.tsx` shows a card per clue (the road, the climate, the continent) with each game's runs listed apart and a link to each game and its daily. Unit tests for the split, the reads and their junk, the sum and the stamps; component tests count a free run's calls by clue and keep a day's reads across a reload, and show the three cards; e2e on desktop and phone plays a Clue mix run to a continent miss and finds each clue's card on Your map with Atlas's calls from the run)
- [x] Web: What's on the ground?: one photo and five land covers (built-up, trees, grassland, water, bare ground), five photos a game dealt by a fair die over the covers, against Atlas's read where its scene clues name one (a city or skyline for built-up, a coast for water), sitting out the rest, with a best kept in the browser (`/on-the-ground`; `web/src/lib/game/onTheGround.ts`: the truth is the photo's own WorldCover class from `concept_labels.csv`; the five covers are the catalog's five common classes, and its handful of shrubland, farmland, snow, wetland, mangrove and moss photos are left out of the deck (`groundMap`, shipped as `bundledGroundCovers`). `dealGround` shuffles each cover's pile and draws each of the five photos from a cover picked by a fair die over the covers with photos left, pure in the seed, so "always built-up" scores about a fifth though two in five catalog photos are built-up. Atlas's call is `atlasGroundCover` in `web/src/lib/trueClues.ts`: its first scene clue that names a cover, a city, modern skyline or European old town for built-up and a coast for water; "No buildings", "Village" and "Countryside" could each be several covers, so they are no read, and it scores nothing there. `web/src/components/OnTheGround.tsx` takes a tap or 1 to 5, and the answer card lights the spot's cover on a band of all five with *You* and *Atlas* written under their calls; only a whole game counts as a best, shown in the Games menu and on the results screen. Unit tests for the deal's evenness and purity on a lopsided deck and the bundled photos, the rare covers left out, Atlas's read and its order, the reducer, the words and the best; component tests deal, reveal on the band, play a keyed game to its best, Atlas's silence and too few photos; e2e on desktop and phone plays a game by tap and key with every button and the answer card on screen, keeps the best across a reload and in the Games menu, fits a 320px phone, presses every listed key, and the axe audit covers the page and its first reveal)
- [x] Web: the ground joins Clue mix as its fourth clue, after the continent, with its own mark in the share squares and its own key row (`web/src/lib/game/clueMix.ts`: `CLUE_CYCLE` is now the road, the climate, the continent and the ground; the truth is the photo's own WorldCover class among What's on the ground?'s five (`bundledGroundCovers`), dealt by the same fair die over the covers with photos left, and Atlas's read is `atlasGroundCover`. Runs dealt before the ground joined keep their three clues: every function that walks a run by its place in the cycle takes the run's own cycle, `clueCycleFor(day)` gives today's run three clues before `GROUND_CLUE_FROM` (2026-11-18) and four from then, and a three-clue deal for a seed is exactly the one the game made before (each clue's piles are shuffled by its place in the cycle), so kept days, their shares and Your clue reading's split by clue all read back as played. A four-clue challenge link leads with `4_`, the miss on a ground step is one letter (`b`, `t`, `g`, `w`, `s`), and a link without the `4_` is still dealt and judged over three clues. The share squares go four to a row under 🛣️🌦️🌍🌱, the cycle chips gain *Ground*, the controls list a key row for the ground (1 to 5), and Your clue reading gains a card for the ground from Clue mix (`clue-mix-ground`). Unit tests for the four-clue cycle and its even ground deal, the unchanged three-clue deal, the day's cycle, the codes and old links, the squares and the day's split; component tests play to the ground by key, count it under its clue, show three chips on an old day or link and four from the ground's first day; e2e on desktop and phone plays all four clues to a miss with every cover on screen at 320px, plays the ground's first day and shares it, and sends and answers a four-clue challenge ending on the ground)

## Milestone 22 — The ground, every day and with friends

What's on the ground? gets what the other clue games have: a daily, a place on Your clue reading,
a link to challenge a friend, practice at the covers you mix up and a stamp to earn. Still the
static site with no accounts: anything kept stays in the browser.

- [x] Web: today's What's on the ground?: five photos a day dealt from the UTC date with the free games' even deal, one try a day, each call kept as it is made so a reload picks up at the next photo, on Today from 2026-11-19, and shared as a score and a square a photo (`web/src/lib/game/groundDaily.ts`: `dailyGroundOrder` is `dealGround` on the seed `whereabout:on-the-ground:<day>`; a day keeps each call whole (your cover, the truth and Atlas's read) and is read back through a validator that works out each call's rightness again; the reducer's `start` takes the calls kept, so play goes on after them. Today reads the day as photos called and right, and calls it against Atlas only when its clues named a cover on all five)
- [x] Web: the ground on Your clue reading: What's on the ground?'s free games and days counted in the ground's figures beside Clue mix's ground steps, against Atlas on the same photos, with a link to today's game (`web/src/lib/game/quickRecord.ts`: `on-the-ground` joins the record games and leads the ground's `CLUE_SOURCES`. A free game's calls are tallied as each is made (`recordFreeRound`), so leaving mid-game still counts them; today's games are read back call by call from the days `groundDaily.ts` keeps (`groundDayTally`, the same `callDayTally` Which climate?'s days now use), and the daily screen never tallies, so nothing is counted twice. Atlas is judged only on the photos its clues named a cover on. `components/QuickRecord.tsx` lists What's on the ground?'s games apart on the ground's card, with *Play* and *Today's* links. The clue stamps still read only the road and the climate; the ground joins them in a later step. Unit tests for the day's tally, its empty days and the sum with Clue mix's ground steps; component tests count a free game's calls and none from today's game, and show the ground's card with both games and today's link; e2e on desktop and phone plays a free game and a call of today's game and finds both on Your map with Atlas's reads, the card on screen, and follows its link back to today's game)
- [x] Web: challenge a friend to What's on the ground?: the same five photos from a link, with your score to beat and your call on each shown once the friend has called it, a head-to-head picture at the end, and *Send yours back* (`web/src/lib/game/groundChallenge.ts`: `?challenge=<five ids>_<five letters>` names the photos in the order shown and the sender's call on each as one letter a cover, `GROUND_LETTER` (`b` built-up, `t` trees, `g` grassland, `w` water, `s` bare ground), which Clue mix's links now share for the ground. The score to beat is not in the link: `groundChallengeScore` counts the calls that match each photo's own WorldCover label. `parseGroundChallenge` takes exactly five different dealable photos (own keys of `bundledGroundCovers`) and five of those letters; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason. `components/OnTheGround.tsx` deals the linked five, and only once the friend has called a photo does the answer card say what the sender called and mark it *Friend* on the band beside *You* and *Atlas*, with the sender's running score; the end lists each call beside the sender's and who won, offers *Send yours back* and *Share head to head* (right or wrong on each photo, kept on Your map), and a whole free game offers *Challenge a friend*. A challenge never counts as a best, though its calls count in Your clue reading as Which climate?'s do; today's game never offers one, and a fresh game drops the link from the address. The head-to-head picture's file name now drops an apostrophe (`whereabout-whats-on-the-ground-head-to-head.png`). Unit tests for the letters and Clue mix's, the link, its junk, the score from labels, the words and the head to head against the catalog; component tests play a linked game to the reply and the picture, set bad links aside and send a free game; e2e on desktop and phone plays a game, follows its link as a friend through the same five with the sender's calls shown after theirs, sends a reply and the 1080px picture, and fits a challenge's answer cards and end buttons on a 320px phone)
- [x] Web: your ground mix-ups: which covers you called for which, on Your clue reading, with a practice game dealt from photos of the covers you misread most (`web/src/lib/game/groundMixUps.ts`: every free call of What's on the ground?, a challenge or practice game included, is kept whole as it is made (the photo's WorldCover class and the one named) under `whereabout:ground-calls`, newest last and capped at 300; today's games are read back from the days `groundDaily.ts` already keeps, and the daily screen never writes to the log, so no call is counted twice. Clue mix's ground steps stay out, as its climate steps stay out of the climate mix-ups. `groundMisreads` ranks the covers called wrong by misses, then miss rate, then the buttons' order, each with what it was called instead, in the buttons' own names (trees, water, bare ground). The practice game is `dealGround`'s even deal over only the top two misreads and the cover each was taken for most, offered only when those covers hold five photos from two of them, with its own best (`whereabout:on-the-ground-mix-ups-best`, through `loadBestGround`/`rememberGround`'s new key), no challenge, and dealt afresh from the log each game. `components/GroundMixUps.tsx` sits under the climates on *Your clue reading*, and `/on-the-ground/mix-ups` plays it. Unit tests for the log, its junk and cap, days added once, the ranking and its ties, the words, the practice covers, the deal's purity and evenness and every bundled pair; component tests keep a free game's calls and none of today's, play a practice game to its own best, and show its empty and too-few screens and the list with its offer; e2e on desktop and phone misreads a game, finds the covers on Your map within the screen, practises them with every photo from the named covers, and sees the practice best; the a11y audit covers `/on-the-ground/mix-ups`)
- [x] Web: a ground reader stamp for five of five at What's on the ground?, and the ground joins the stamp for reading a clue better than Atlas over at least 30 photos (`web/src/lib/stamps.ts`: *Reading the clues* now holds six stamps. `loadClueSources` adds `bestGround`, the better of the free best (`loadBestGround()` on its own key, so a practice game of your mix-ups, kept under `whereabout:on-the-ground-mix-ups-best` and dealt from fewer covers, never earns it) and the most right in any whole day of today's What's on the ground? (a day short of five calls is left out), and `ground`, the ground's figures on Your clue reading (`clueReading`), so What's on the ground?'s free games, challenges and days and Clue mix's ground steps all count, with Atlas judged only on the photos its clues named a cover on. The climate and ground readers share `wholeGameStamp` (progress in photos right, and the rate over every call of that clue as the note until earned); *Ground ahead of Atlas* is `aheadStamp`, the same 30-photo, whole-percent rule as the road and the climate. `/stamps` links What's on the ground? beside the other clue games. Unit tests for four and five of five, the climate's best earning nothing here, the lead over 29 and 30 photos read with Atlas and behind it, and the stored sources with a practice best and an unfinished day left out and Clue mix's ground steps counted; component tests earn both ground stamps from a free record and today's game; e2e on desktop and phone reads the ground reader's progress and note past a practice best, the gap behind Atlas without a progress bar, fits a 320px phone and follows the link to What's on the ground?)

## Milestone 23 — Your album

Every photo the game deals becomes something to collect: an album that fills in as you play,
continent by continent, with each photo to look back on, a way to find the ones still missing,
stamps for filling it and a picture to show it off. Still the static site with no accounts: the
album is read from what the browser already keeps.

- [x] Web: your album: `/album` lists every photo you've played under its continent, newest first, each with its picture, how close your pin landed and its credit, how many of the photos dealt you've found in all and on each continent, and a blank card per continent counting what's left with a game there to find it; linked from Your map and the results screen (`web/src/lib/album.ts`: `buildAlbum` files your map's history (`lib/playedMap.ts`, a photo's latest try) under each dealt photo's continent, dropping photos the site no longer deals, so found can never pass the total. The page is given only `bundledContinents`, each dealt photo's id and continent, so the blank cards give nothing away; a found photo's picture and credit come from its own record, fetched by `eachLimited` four at a time and only for the photos on screen (ten a continent until *Show all*). `e2e/album.spec.ts` checks the blank cards add up to the whole album, plays two rounds and finds both photos with their pictures under their continents with no sideways scroll on a phone, and follows a blank card to a game on its continent; `/album` joins the axe audit, empty and after a game)
- [x] Web: open a photo in your album: tap a found photo to see it large with its postcard (the Commons description and the Wikipedia link), how far off your pin and Atlas's landed and who got closer, its points and the day you found it, and page through the continent with ← and →, a swipe or the buttons (`web/src/components/AlbumViewer.tsx`: a modal dialog that takes focus on Close, keeps Tab inside, closes on Esc, Close or a tap outside and hands focus back to the card it came from; `stepIn` holds the page at both ends and `swipeStep` turns it only on a sideways move of 50 px or more that is wider than it is tall, so a scroll or a tap never does. Atlas's distance is measured from its guess in the photo's record to the answer your map kept, as on Your closest calls; the open photo and its neighbours join the records the album fetches, so the next one is ready. `e2e/album.spec.ts` plays three rounds, opens the newest find, checks its day, both distances and picture, turns the page with the arrow keys and closes back to its card on desktop and phone; the open viewer joins the axe audit)
- [x] Web: find the rest: a five-photo game dealt only from photos missing from your album, anywhere or on one continent, from the album's blank cards and the results screen, until the album is full (a `find` game mode with an optional continent, opened from `?find` or `?find=europe` and kept by the resume store like any other: `findPool` takes the album's photos, or a continent game's, and `dealMissing` (`web/src/lib/album.ts`) shuffles the ones not yet revealed, preferring those not dealt lately; with fewer than five left it deals them first and fills the game from photos already found. The home page now carries each photo's continent, a few bytes a photo and never a location, and `check-bundle` still finds no catalog data in its scripts. The header counts what was missing as the game was dealt; the results offer *Find more* while that page has photos left and a *Find the rest* card while the album does; an address asking for a full album opens a fresh game. `e2e/album.spec.ts` follows a blank card to its continent's find game and plays a find game from the album, checking that the photo already found never comes back and the album counts three)
- [x] Web: album stamps: one for each continent's page complete and for a quarter, half and all of the album, on Stamps with how close you are, from the same history the album reads (`albumStamps` in `web/src/lib/stamps.ts` builds the album with the album page's own `buildAlbum` from `bundledContinents` and your map's history, so a stamp and the album always count the same; a share needs `ceil(total × share)` photos and never zero, a page every photo the game deals on that continent, and the stamps count photos only, never which ones. Page ids cover every continent so a kept stamp reads back even for a page the deck no longer has; once earned a stamp stays, like the rest, after its photos age out of the capped history. A *Your album* group on Stamps links to the album and *Find the rest*; `e2e/stamps.spec.ts` follows that link, plays a round and finds the whole album's and one page's count gone up by one, with no sideways scroll at 320 px)
- [x] Web: share your album: a picture of how full each continent's page is, with your closest finds, shared like the head-to-head pictures, and a text line of counts only (`web/src/lib/albumShare.ts`: `albumShareCard` reduces the album to counts, each page's found and total, and the three closest finds as a distance and a continent, so the picture can't name a photo; `albumShareLayout` lays out a bar per page (sonar once full) and the finds' closeness shapes in the player's units, painted by the share card's `drawShareImage` through a shared `renderLayout`, and `albumShareText` is the line of counts with the game's home page. *Share your album* sends both and, where it saves the picture instead, copies the line; *Share as text* sends the line alone. `albumShare.test.ts` holds every word drawn against the whole catalog's places, countries, ids and authors and every shape inside the frame; `e2e/album.spec.ts` plays a round, saves the 1080 px PNG and checks both shares carry the counts and never the place)

## Milestone 24 — World Tour

A journey around the world against Atlas: beat it on its home ground, continent by continent,
with each leg a continent game the site already deals. The tour gives the five-photo game a goal
that spans many visits, then grows a globe of the route, stamps, a picture to share and a harder
second lap. Still the static site with no accounts: anything kept stays in the browser.

- [x] Web: the World Tour: `/tour` lays out a route of continent legs (Europe, Africa, Asia, Oceania, South America, North America, Antarctica; only those the deck deals a game on), each cleared the first time you outscore Atlas over a five-photo continent game there, with the next stop, each leg's best against Atlas and tries, and a game on each; any continent game counts, and its results screen says who holds the leg, how many are cleared and offers *Next stop* (`web/src/lib/tour.ts`: `rememberLeg` keeps each leg's tries, biggest lead and first day cleared under `whereabout:tour`, judged on the photos Atlas also guessed, strictly more points to clear; `nextStop` is the first leg of `tourRoute` not cleared, so a later leg cleared first stays cleared. `components/Tour.tsx` reads it after hydration; `Summary.tsx`'s *World Tour* card words a first clear, a repeat win, a loss on a held leg and a tie. In the Games menu. The results' square legend now wraps between its bands, so a 320px phone no longer scrolls sideways. Unit tests for the route, the record, its junk and blocked storage; component tests for the page's leg states and the card's outcomes; e2e on desktop and phone opens the tour from the Games menu, plays Europe, finds the leg judged on the points the results show, and from a seeded clear follows *Next stop* to the next continent's game at 320px; `/tour` joins the axe audit)
- [x] Web: the route on a globe: `/tour` draws the legs as arcs between the continents on the night (or daylight) chart, the cleared ones lit, flying to the next stop on load, with the list kept below for keyboards and screen readers (`web/src/lib/tourMap.ts`: `TOUR_STOPS` is a fixed point near the middle of each continent, chosen for the drawing and never a photo's location; `tourMap` turns the route and the record into GeoJSON stops (cleared, next or ahead) and great-circle arcs (`greatCirclePath`, unwrapped so the Pacific leg crosses the antimeridian the short way), an arc flown only once both its ends are cleared and the one into the next stop marked next. `components/TourGlobe.tsx` draws them above the list: flown arcs solid gold, the rest dashed (the next in sonar, thicker), a cleared stop filled, the next ringed and larger, one ahead hollow, so colour is never the only cue; a small key names the three. It waits for the record to be read after hydration, then flies to the next stop once (a jump with reduced motion) and stays on the whole route once the tour is complete; Colours repaints it in place by day or night. The globe's name reads the route, the legs flown and the next stop, and a browser without WebGL says so with the list still there. Unit tests for the stops, states, focus, a shorter route and smooth arcs; component tests for the drawn data, the flight, reduced motion, the repaint, a complete tour and no WebGL; e2e on desktop and phone seeds two cleared legs and finds every stop drawn, one arc lit, the flight to the third stop and the list below the globe with no sideways scroll)
- [x] Web: tour stamps: a stamp for each leg cleared and one for the whole tour, on Stamps with how many legs are left, from the same record the tour page reads (`web/src/lib/stamps.ts`: `tourStamps` reads `StampSources.tour`, the route `tourRoute` gives the tour page and the record `loadTour` keeps, into a *World Tour* group: one stamp per leg in route order, earned once the leg is cleared, a leg played but not cleared noting its best game against Atlas in `closestWords`, and *The whole tour* counting legs cleared of the route, so a leg off the route never counts. Ids exist for every stop `TOUR_ROUTE` can have and are kept like every stamp, so a cleared leg stays collected. `/stamps` passes the same route as `/tour`, and the group's intro links to the tour. Unit tests for the order, a near miss and a tie, a complete tour, no route and keeping; a component test reads a stored tour; e2e on desktop and phone seeds a cleared and a lost leg, finds both stamps and the legs left at 320px, and follows the intro to `/tour`)
- [x] Web: share your tour: a picture of the route with each leg's lead or deficit against Atlas and a line of counts, shared like the album's, never naming a photo (`web/src/lib/tourShare.ts`: `tourShareCard` reduces the route and the record `/tour` reads to each leg's state (`stopState`, as the globe draws it) and its best game's margin over Atlas, so there is no photo to name; `tourShareLayout` draws the route as a line of stops told apart by size and fill as well as colour (cleared filled gold, the next a larger sonar ring, one ahead a small hollow ring), the line between two cleared stops lit gold and the one into the next stop sonar, then a row per leg with where it stands and its margin (+, a true minus, tied or not played), painted through the shared `renderLayout`; `tourShareText` is the headline, each leg's margin with a tick once cleared, and a link to `/tour`. `components/TourShare.tsx` shows *Share your tour* and *Share as text* on `/tour` once a leg of the route is played. `tourShare.test.ts` checks the card, the text, the stops' looks and order, every shape inside the frame for the longest route, and that every word drawn is a number, a continent or the picture's own label; a component test shares the text; e2e on desktop and phone seeds a cleared and a lost leg at 320px, saves the 1080 px PNG and checks both shares carry the same margins with no sideways scroll)
- [x] Web: the second lap: once the tour is complete, a Blitz lap where each leg is a continent game against the 30-second clock, with its own progress on `/tour` (`web/src/lib/game/mode.ts`: a continent game can carry `blitz`, so `isTimedMode` puts its five photos on the Blitz clock, the resume store keeps it apart from the untimed game, and `?region=europe&blitz` opens one, titled *Europe Blitz*. `web/src/lib/tour.ts`: the lap is a `TourLap`, `first` or `blitz`, and the Blitz lap is the same `TourRecord` kept under its own key, `whereabout:tour-blitz`, through `loadTour` and `rememberLeg`, so only a continent Blitz counts on it and neither lap clears the other's legs; a `LegResult` says which lap it was. `components/Tour.tsx` draws both laps' legs with one `Legs` list and adds a *Second lap: Blitz* section that says what clearing the route opens until it is complete, then shows its own progress bar and legs, each linking to that continent's Blitz. The results' *World Tour* card names the lap and its next stop (*Next stop: Africa Blitz*), and a first lap just completed says the Blitz lap is open. The stamps e2e's full day now seeds What's on the ground?'s daily, a daily game from 2026-11-19 on. Unit tests for the two laps' records kept apart, a saved continent Blitz and its kind; component tests for the lap shut, open with its legs and links, complete from storage, and the results card on the Blitz lap; e2e on desktop and phone seeds a complete tour at 320px, plays Europe's Blitz from `/tour` on the clock, finds it on the Blitz lap only and back on `/tour`)

## Milestone 25 — Bullseye: how sure are you?

A game about knowing your own error, the thing a geolocation model's confidence is meant to tell
you. Each pin comes with a bet: a ring around it, tighter rings paying more but only if the photo
falls inside. Atlas bets too, its ring set by its own confidence, so every game is a small,
visible calibration test of player and model side by side. Still the static site with no accounts.

- [x] Web: Bullseye: `/bullseye` deals five photos; with each pin you bet one of four rings (250, 750, 2,000 or 5,000 km, worth 1,000, 500, 250 or 100), drawn true on the sphere around the pin as you move it; a photo inside the ring scores the ring's points and outside nothing. Atlas bets on every photo it guessed, its pin its guess and its ring from its confidence by a fixed rule; the answer draws both rings, Atlas's dashed, with each side's ring, distance and points, and the end screen counts the rings held, Atlas's total and your best. In the Games menu and controls sheet (1 to 4 pick a ring, G bets) (`web/src/lib/game/bullseye.ts`: `RINGS`, `bet` (a photo on the ring's line counts as inside), `atlasRing` from `ATLAS_RING_FROM` = 80/50/20%, a pure `bullseyeReducer` that carries the ring bet to the next photo, and the best under `whereabout:bullseye-best`; `circlePath` in `lib/geo.ts` walks the great-circle destination at even bearings, unwrapped across the antimeridian and round a pole; `ringLines` in `lib/reveal.ts` and a `rings` prop on `components/Globe.tsx` draw them in each actor's colour, Atlas's dashed, repainted with Colours. `isTypingTarget` no longer counts a radio button or checkbox as typing, so G still bets with focus on the ring just tapped. Unit tests for the rings, the line, Atlas's rule and junk, the reducer, the words and the best, and the circle's radius, closure, antimeridian and pole; component tests draw and redraw the ring as the bet changes by tap and key, bet with focus on a ring, score inside and outside with Atlas's ring, and finish with the best kept; Globe tests for the ring layers; e2e on desktop and phone opens it from the Games menu, plays a whole game by keyboard and tap, scores the ring inside and nothing outside, keeps the best in the Games menu and fits the rings on a 320px phone; `/bullseye` joins the axe audit, its first answer too, the touch help list and the 360px Games-button check)
- [x] Web: today's Bullseye: the same five photos for everyone on the same UTC day, one try a day, picked back up after a reload at the photo it was left on, with a share line of each photo's ring and whether it held, spoiling no place (`/bullseye/daily`; `web/src/lib/game/bullseyeDaily.ts`: `dailyBullseyeOrder` shuffles the deck on its own seed, `whereabout:bullseye:<day>`; each bet is kept under `whereabout:bullseye-daily` the moment it is made, and read back only through `settleBet` in `bullseye.ts`, so a stored day's inside and points are rebuilt from its distance and ring and can't be forged. The reducer's `start` takes the rounds kept and resumes at the first photo not bet on, on the ring last bet; a finished day shows its result through `DailyRunResult` and never deals again, and the free games' best is untouched. `bullseyeDailyShare` is the points, rings held, each photo's ring size in the player's units with a square for held or not, and Atlas's points and rings. Today lists it from 2026-11-21 and calls it against Atlas when Atlas bet every photo, which also gives it a Beat Atlas stamp; the free game and today's link to each other. Unit tests for the deal, the kept day and its junk, a forged score and the share; component tests resume after a remount on the ring last bet, finish into the day's result with the share, never deal again and leave the best alone; e2e on desktop and phone follows the free game's link, deals a fresh browser the same first photo, reloads after a bet, plays the day out, shares the rings and fits both pages' header and rings on a 320px phone; `/bullseye/daily` joins the axe audit, and Today's and Stamps' full days seed it. The free Bullseye e2e now accepts a pin under 10 km, which reads to a tenth)
- [x] Web: challenge a friend to Bullseye: the same five photos from a link, with your ring and points on each shown once the friend has bet, the total to beat, a head-to-head picture and *Send yours back* (`web/src/lib/game/bullseyeChallenge.ts`: `?challenge=<five ids>_<five ring keys>_<five distances>` names the photos in the order shown, the sender's ring on each by its key (`1` the tightest) and how far off each pin landed in whole kilometres, rounded up so a ring's verdict survives the rounding (250.4 km is outside the 250 km ring and so is 251). The points to beat are never carried: `bullseyeFriendBet` settles each photo through `settleBet`, the rule the daily game reads its kept bets back with, so a link can't claim points its rings didn't hold; it names no pin, only distances. `parseBullseyeChallenge` takes five different photos the deck deals, a ring key each and distances up to half the Earth's circumference; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason and drops the link from the address. `components/Bullseye.tsx` deals the linked five, says the points to beat in the header with the friend's running score in place of the best, and only once you have bet on a photo does its answer card give the friend's ring, distance and points; the end lists both bets photo by photo and who won, offers *Send yours back* and *Share head to head* (each side's points and ring on each photo, kept on Your map), and a whole free game offers *Challenge a friend*. A challenge never counts as a best; today's game never offers one. Unit tests for the link, the rounding, its junk, the settled score, the words and the head to head against the catalog; component tests play a linked game to the reply, set bad links aside and send a free game; e2e on desktop and phone plays a game, follows its link as a friend through the same five with the sender's ring shown after theirs, sends a reply and the 1080px picture, and fits a challenge's answer cards and end buttons on a 320px phone)
- [x] Web: your calibration: on Your map, how often each of your rings held its photo over every Bullseye game, beside how often Atlas's did, drawn as a small chart of rings held against rings bet, from what the browser keeps (`web/src/lib/game/bullseyeCalibration.ts`: a `RingTally` of photos bet and held per ring for each side; free games and challenges add each photo's bets as they are placed (`recordBullseyeRound`, called from `Bullseye.tsx`'s bet, never on today's game) under `whereabout:bullseye-calibration`, and `loadCalibration` adds today's kept days (`loadBullseyeDays`) read back through `settleBet`, so no bet is counted twice and a stored day can't claim a held ring. Only counts are kept; `parseCalibration` drops a tally holding more than it bet, a missing ring, or Atlas betting more photos than you. `calibrationLeader` compares the two rates crossed over, so equal rates on different counts read level. `components/BullseyeCalibration.tsx` shows *Your calibration* on Your map once a photo is bet: the headline, who holds more often, and a card per ring with a meter for you and Atlas, linking to both Bullseye games. Bets placed before this release weren't kept, except today's games. Unit tests for the tallies, today's days counted once, junk and forged tallies, and the words; component tests for the chart and that a free bet is tallied and a daily one is not; e2e on desktop and phone bets two photos at 320px, leaves mid-game and finds both on the tight ring with Atlas's bets matching its answer cards and no sideways scroll; Your calibration joins the axe audit after Bullseye's first answer)
- [x] Web: Bullseye stamps: *Five tight rings* for the 250 km ring bet and held on all five photos of one game, and *Surer than Atlas* for your rings holding their photos more often than Atlas's over at least 30 photos it bet on beside you, in a *Bullseye* group on Stamps with progress and the rates so far (`web/src/lib/game/bullseye.ts`: `tightRingsHeld` counts a game's tightest rings that held, and a whole free game keeps its most under `whereabout:bullseye-tight-best` through `rememberTight`; `loadBestTight` also reads a perfect free best kept before then as five, since only five tight rings held score 5,000. A challenge never counts, as it never counts as a best. `web/src/lib/stamps.ts`: `loadBullseyeSources` takes the most of that and each whole day today's Bullseye keeps, and the calibration Your map reads (`loadCalibration`); `bullseyeStamps` counts the photos Atlas bet on toward the 30 and calls the lead with `calibrationLeader`, so the stamp and Your calibration always agree, a level or trailing record past 30 noting both rates. The group's intro links to both games and to Your map. Unit tests for the count, the kept most and its junk, the stamps' progress, a lead, a tie and a trail, Atlas's photos only, keeping, and the sources from free games and days; component tests read both stamps from storage and check a free game keeps its tight rings only when whole, and a challenge and today's game never do; e2e on desktop and phone follows the intro to Bullseye, plays a whole game on the 250 km ring, finds the stamp collected and the bets beside Atlas counted at 320px, and follows the intro to Your map)

## Milestone 26 — Spot the clue: read the model

A game about Atlas's eyes rather than the map. Atlas's real occlusion saliency (which patches of
the photo its country pick leaned on, `docs/decisions/0003`) becomes something to guess at: the
player picks the square they think told Atlas most, and the map is the answer. It turns an
interpretability tool into play, on phone and desktop alike. Still the static site with no
accounts: anything kept stays in the browser.

- [x] Web: Spot the clue: `/spot-the-clue` deals five photos whose "where Atlas looked" map has a square that mattered; each shows the square Atlas saw and the country it picked, as the map's own 7 × 7 grid of squares to tap, or to walk with the arrow keys and lock in with G. The answer lays the real map over the photo, your square gold and the most telling dashed, scores your square 1,000 times its value over the map's largest, and says what Atlas picked, how sure, and whether it was right; the end screen totals the five and keeps the best, shown in the Games menu (`web/src/lib/game/spotClue.ts`: `playableLooked` and `spotIds` pick the photos at build time into `bundledSpotIds`, ids only; `cellAt`, `stepCell` and `cellName` place a square, `spotPoints` and `hottestCells` score it, so the hottest is always the full 1,000 and ties count as hottest; a pure `spotReducer`; the best under `whereabout:spot-the-clue-best`, refused past 5,000. `components/SpotClue.tsx` sizes the square to the space left with container units and keeps one grid square in the tab order. Unit tests for the deal over the real catalog, the grid, the points, the words, the reducer and the best; component tests move by key, tap, score and finish with the best; e2e on desktop and phone opens it from the Games menu, scores Atlas's hottest square by tap and a cold one by keys from `atlas.json`, fits a 320px phone, and finds the best in the Games menu; it joins the axe audit, its first answer too, the controls sheet with every key pressed, and the 360px Games-button check)
- [x] Web: today's Spot the clue: the same five photos for everyone each UTC day, one try a day, resumed after a reload at the next photo, with a share line of each photo's points as warm or cold squares, spoiling no place; on Today (`web/src/lib/game/spotDaily.ts`: `dailySpotOrder` deals five of the playable photos on its own seed, `whereabout:spot-the-clue:<day>`; each square is kept under `whereabout:spot-the-clue-daily` as it is locked in, and `parseSpotDay` reads back only whole points up to 1,000 with the hottest always the full 1,000; `settleSpot` scores each kept square again with `spotResult` once its photo's map arrives, so the day's result never trusts storage. `spotReducer`'s start takes `from` to resume. The share line is the points, Atlas's most telling squares found and a square per photo by the answer card's verdict (🟩 spot on, 🟨 warm, 🟧 cool, 🟥 cold), no place and no square's position. `components/SpotClue.tsx` takes `daily`: no best, the free game's best untouched, and the free and daily pages link to each other. Today lists it from 2026-11-23 with no call against Atlas, which is the answer here, so it also adds no Beat Atlas stamp (`VERSUS_GAMES`). Unit tests for the deal, the kept day, its junk, the settling, the share and Today's line; component tests resume after a remount, finish the day and settle a forged one from the maps; e2e on desktop and phone plays the day from the free game's link, reloads mid-game, shares, finds the day not dealt again and fits a 320px phone; Today's and Stamps' full days seed it; axe on the new page)
- [x] Web: challenge a friend to Spot the clue: the same five photos from a link carrying each square picked, the friend's square shown after theirs on the map, the total settled from the squares by the game's own rule, *Send yours back* and a head-to-head picture (`web/src/lib/game/spotChallenge.ts`: `?challenge=<five ids>_<five squares>` names the photos in the order shown and the sender's square on each as its index on the photo's grid. The points are never carried: `spotFriendResult` scores each square with `spotResult` against the photo's real map as its record arrives, so a link can't claim points its squares didn't earn, and a square past the grid scores nothing; `spotChallengeScore` waits until every map it needs is in. `parseSpotChallenge` takes five different photos Spot the clue deals and a square each up to 255; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason and drops the link from the address. `components/SpotClue.tsx` fetches all five records up front on a challenge, shows the points to beat and the friend's running score in the score column, and only once you have locked in marks the friend's square on the map in red with a line on the answer card; the end lists both squares photo by photo and who won, offers *Send yours back* and *Share head to head* (each side's points and verdict per photo, kept on Your map), and a whole free game offers *Challenge a friend*. A challenge never counts as a best; today's game never offers one. The header now keeps the Games and controls buttons under the title, so the title no longer runs under them at 320px, and a screen under 600px tall drops the answer card's "where the clue sits" sentence to keep the photo in view. Unit tests for the link, its junk, the scoring against maps, waiting for a map, the words and the head to head against the catalog; component tests play a linked game to the reply, set bad links aside and send a free game; e2e on desktop and phone plays a game on Atlas's hottest squares, follows its link as a friend through the same five with the sender's square shown after theirs, sends a reply and the 1080px picture, and fits a challenge's answer cards and end buttons on a 320px phone)
- [x] Web: your read of Atlas on Your map: over every Spot the clue game, how often your square was warm or better, how many squares away from Atlas's hottest it landed on average, and where on the photo you tend to look beside where Atlas does, as two small 3 × 3 charts, from counts the browser keeps (`web/src/lib/game/spotRead.ts`: `recordSpotRead` adds each square as it is locked in, from the photo's real map, under `whereabout:spot-the-clue-read`, in free games, challenges and today's game alike; today's kept days hold no maps, so they are never read back and nothing counts twice. A square is warm or better at 500 points, the answer card's "Warm"; `squaresAway` counts steps to the nearest of the hottest squares, diagonals as one; `cellThird` puts your square in a third of the photo by its centre (a 7 × 7 grid splits two, three and two), and Atlas's third is where its map's importance sits (`hotspot`), the place the answer card's "Atlas's clue sits mostly toward…" names, or none on a map where nothing mattered. Only counts are kept; `parseSpotRead` drops a read with more warm squares than picked, steps past any grid, a square in no third or more of Atlas's places than photos. `components/SpotRead.tsx` shows *Your read of Atlas* on Your map once a square is picked: the headline, where each side looks most, and two 3 × 3 charts side by side, each third shaded by its share with its count, linking to both Spot the clue games. Squares picked before this release weren't kept. Unit tests for the thirds, the steps, the counts, Atlas's place, keeping, junk and the words; component tests for the charts and that today's game counts each square once over a reload while a stored day adds none; e2e on desktop and phone picks Atlas's hottest square and a corner at 320px, leaves mid-game and finds both counted with the steps and thirds from `atlas.json` and no sideways scroll; Your read of Atlas joins the axe audit after Spot the clue's first answer)
- [x] Web: Spot the clue stamps: *Mind reader* for Atlas's most telling square found on all five photos of one game, and a running count of hottest squares found, in a group on Stamps with progress (`web/src/lib/game/spotClue.ts`: a whole free game keeps the most of Atlas's hottest squares found under `whereabout:spot-the-clue-hottest-best` through `rememberHottest`, never a challenge, as it never counts as a best; a perfect best kept before isn't read as five, since a square a whisker below the hottest can round to the full 1,000. `lib/game/spotRead.ts`: your read of Atlas now also counts `hottest`, each square that was one of the map's hottest, in every game; a read kept before reads back with none, and one with more hottest than warm is dropped. `web/src/lib/stamps.ts`: `loadSpotSources` takes the most of that and each whole day today's Spot the clue keeps, and the running count from the read; *Sharp eye* is earned at `SPOT_FOUND_STAMP` = 25 found and then notes the count. The *Spot the clue* group's intro links to both games and to Your map. Unit tests for the kept most, its junk and blocked storage, the hottest count with ties and an empty map, old reads, the stamps' progress and the sources from free games and days; component tests read both stamps from storage and check a whole free game keeps its hottest found while today's and a challenge never do; e2e on desktop and phone follows the intro to Spot the clue, finds Atlas's hottest on all five photos, finds Mind reader collected with five squares counted at 320px, and follows the intro to Your map)

## Milestone 27 — Trust Atlas?: read its sureness

A game about the number Atlas puts on its own answer. Atlas names a country and says how sure it
is; the player calls whether it is right. On the photos the game ships Atlas names the right
country a little under half the time, so the skill is reading its confidence and the photo, and
Atlas makes the same call about itself by a fixed rule, so each game is a small calibration check
of player and model side by side. Still the static site with no accounts.

- [x] Web: Trust Atlas?: `/trust-atlas` deals ten photos Atlas named a country for; each shows Atlas's country and how sure it was, in words and on a meter, to call with *Trust it* or *Doubt it* (Y or N). The answer tags the real country on the photo, says where it sat on Atlas's shortlist when Atlas missed, and what Atlas's own call was, as Atlas trusts any answer it gave at least 50%; the end screen counts your correct calls beside Atlas's own and keeps the best, shown in the Games menu (`web/src/lib/game/trustAtlas.ts`: `atlasPick` reads the top country and its probability, `trustIds` picks the photos at build time into `bundledTrustIds`, ids only; `trustResult` judges both calls on the catalog's true country, `atlasCall` is the fixed rule at `ATLAS_TRUSTS_FROM`, `truthRank` places the real country on the shortlist; a pure `trustReducer`; the best under `whereabout:trust-atlas-best`, refused past ten. Unit tests for the pick and its junk, the deal over the real catalog with photos Atlas got right and wrong, both calls, the shortlist, the reducer, the words and the best; component tests for the question and meter, a tapped call with Atlas's own, ten photos by key into the results with the best, an unfinished game and an empty deck; e2e on desktop and phone opens it from the Games menu, plays ten photos judged from `atlas.json` and the catalog by tap and key, keeps the best in the Games menu and fits a 320px phone; it joins the axe audit, its first answer too, the controls sheet with every key pressed, and the 360px Games-button check)
- [x] Web: today's Trust Atlas?: the same ten photos for everyone each UTC day, one try a day, resumed after a reload at the next photo, with a share line of each call as a square, spoiling no place; on Today, against Atlas's own calls
- [x] Web: challenge a friend to Trust Atlas?: the same ten photos from a link carrying each call, the friend's call shown after yours, the score settled from the calls by the game's own rule, *Send yours back* and a head-to-head picture (`web/src/lib/game/trustChallenge.ts`: `?challenge=<ten ids>_<ten calls>` names the photos in the order shown and the sender's call on each as `t` or `d`. Whether a call was right is never carried: `trustFriendResult` judges each with `trustResult` on the photo's real country as its record arrives, so a link can't claim calls that weren't right; `trustChallengeScore` waits until every record it needs is in. `parseTrustChallenge` takes ten different photos Trust Atlas? deals and exactly ten calls; a cut-short link or one whose photos have left the deck deals a fresh game with a one-line reason and drops the link from the address. `components/TrustAtlas.tsx` fetches all ten records up front on a challenge, shows the calls to beat and the friend's running count in the score column in place of the best, and only once you have called says the friend's call on the answer card; the end lists both calls photo by photo and who won, offers *Send yours back* and *Share head to head* (each side's call and whether it was right per photo, never a country, kept on Your map), and a whole free game offers *Challenge a friend*. A challenge never counts as a best; today's game never offers one. Unit tests for the link, its junk, the judging, waiting for a record, the words and the head to head against the catalog; component tests play a linked game to the reply, set bad links aside and send a free game; e2e on desktop and phone plays a game of right calls, follows its link as a friend who trusts every answer, with the sender's call shown after theirs, sends a reply and the 1080px picture, and fits a challenge's answer cards and end buttons on a 320px phone)
- [x] Web: your trust on Your map: over every Trust Atlas? game, how often you trusted Atlas when it was right and doubted it when it was wrong, by how sure it was (low, middling, high), beside Atlas's own rule, from counts the browser keeps (`web/src/lib/game/trustRead.ts`: `SURENESS` bands Atlas's probability as low (under 25%), middling (25% to under 50%) and high (from `ATLAS_TRUSTS_FROM`, 50%), so its rule doubts every low and middling answer and trusts every high one. Each band keeps only counts: photos called, how many Atlas got right, how many of those you trusted and how many of the wrong ones you doubted; the rule's correct calls are worked out from Atlas's right answers (`ruleCorrect`), never stored, and `parseTrustRead` drops counts that can't agree with themselves. `recordTrustRead` adds each call once as it is made, with the sureness from the photo's record, in free games, challenges and today's game alike, under `whereabout:trust-atlas-read`; today's kept days hold no sureness, so they are never read back and a reload adds nothing. `components/TrustRead.tsx` shows *Your trust* on Your map once a call is made: the headline, who calls more right, and a card per band with Atlas's record there, what you trusted and doubted, and a meter each for you and Atlas's rule, linking to both games. Calls made before this release weren't kept. Unit tests for the bands, the counts, the rule, junk, keeping and the words; component tests for the chart, a free call landing in its band, today's game counted once over a reload and a stored day adding none; e2e on desktop and phone makes three calls at 320px, leaves mid-game and finds each band's counts from `atlas.json` and the catalog with no sideways scroll; Your trust joins the axe audit after Trust Atlas?'s first answer)
- [x] Web: Trust Atlas? stamps: *Lie detector* for every call right in one game, and a stamp for calling more right than Atlas's own sureness over at least 50 photos, in a group on Stamps with progress (`web/src/lib/stamps.ts`: `loadTrustSources` takes the most calls right of the free game's best (`loadBestTrust`, kept only for a whole free game, never a challenge) and each whole day today's Trust Atlas? keeps, and every call from your trust on Your map (`loadTrustRead`). *Lie detector* is earned at all `TRUST_PHOTOS` = 10 right; *Second opinion* needs `TRUST_READ_PHOTOS` = 50 photos called and then compares your calls with Atlas's own rule through `trustReadLeader`, so the stamp and Your trust always agree; level isn't ahead, and the note gives both counts. The *Trust Atlas?* group's intro links to both games and to Your map. Unit tests for both stamps' progress, a lead, a tie and a trail in either band, a forged best, and the sources from free games, a part-played day and the read; component tests read both stamps from storage and collect Lie detector; e2e on desktop and phone follows the intro to Trust Atlas?, calls all ten right, finds Lie detector collected with ten calls counted beside the rule's at 320px, and follows the intro to Your map)

## Milestone 28 — Which fooled Atlas?: where the model goes wrong

A game about Atlas's misses rather than its answers. Two photos side by side: which one did Atlas
place further from where it was taken? Atlas's pins range from a few kilometres to the far side of
the planet on the photos the game ships, so the skill is reading what makes a place hard for a
model (a generic beach, a lookalike city) against what gives it away. Atlas plays the same pairs by
its own sureness, picking the photo it was less sure of, so every run is also a check of whether
it knows when it is lost. Still the static site with no accounts.

- [x] Web: Which fooled Atlas?: `/fooled-atlas` deals pairs from the photos Atlas pinned; pick the one Atlas missed by more with a tap or 1 and 2, higher-or-lower style until the first wrong pick. The answer tags each photo with Atlas's miss and draws both on a log scale from spot on to the other side of the world, and says which photo Atlas was less sure of, its own pick, with its tally this run; the best run is kept and shown in the Games menu (`web/src/lib/game/fooledAtlas.ts`: `atlasMissKm` is the haversine from the photo to Atlas's pin, `fooledIds` picks the photos at build time into `bundledFooledIds`, ids only, so no miss reaches the page before its answer. `judgeFooled` counts misses within `TIE_RATIO` = 1.5 of each other, or both under `NEAR_KM` = 25 km, as too close to call; `atlasFooledPick` is the photo with the lower probability; a pure `fooledReducer`; the best under `whereabout:fooled-atlas-best`. Unit tests for the miss, the deal over the real catalog, the ties, Atlas's pick, the reducer, the words and the best; component tests for the deal and prefetch, a reveal with Atlas's pick, a wrong pick by key ending the run, a dead heat and too few photos; e2e on desktop and phone opens it from the Games menu, plays pairs judged from `atlas.json` and the catalog by tap, key and Enter, ends on a wrong pick, keeps the best in the Games menu and fits a 320px phone; it joins the axe audit, its first answer too, the controls sheets and the Games menu's 360px check)
- [x] Web: today's Which fooled Atlas?: one run a day dealt from the UTC date, one try a day, kept after every pick so a reload resumes it, shared as a line of squares that names no place, on Today (`/fooled-atlas/daily`, `web/src/lib/game/fooledDaily.ts`: `dailyFooledOrder` shuffles the photos Atlas pinned on its own seed, `whereabout:fooled-atlas:<day>`, so it is never Further North's or the Daily Five's order; the run is kept per UTC day under `whereabout:fooled-atlas-daily` through the shared `dailyRuns.ts`, and `fooledReducer`'s `start` takes the kept streak and Atlas's tally so a reload resumes at the pair after it. The free runs' best is untouched and the free and daily pages link to each other. Today lists it from 2026-11-26 as a streak game set against Atlas's own picks, which adds a *Beat Atlas* stamp; Today's and Stamps' e2e full days seed it. Unit tests for the order, the kept days, resuming and the share; component tests for the deal, a reload mid-run, a miss, a finished day and a cleared day; e2e on desktop and phone plays it from the free page, reloads mid-run, ends on a miss judged from `atlas.json`, shares a line with no place and fits a 320px phone; axe audits the page. The free-run e2e also now reads a short miss written with a decimal point, like 1.7 mi)
- [x] Web: challenge a friend to Which fooled Atlas?: the same pairs from a link, with the run to beat and the photo the friend picked on the pair that ended their run, *Send yours back* and a head-to-head picture (`web/src/lib/game/fooledChallenge.ts`: a run is a chain like Further North's, so the link reuses `northChallenge.ts`'s shape, `?challenge=<ids>_<seed>_<streak>`, checked against the photos Atlas pinned (`bundledFooledIds`), and a friend past the sender's miss plays on through the rest of them shuffled by the seed. The pair that ended the run needs nothing more in the link: a wrong pick is never a dead heat, so the sender picked the photo Atlas missed by less (`friendMissPick`), shown as *Friend's pick* only after the friend has picked. The message adds Atlas's own-pick tally; it and the head-to-head (`fooledHeadToHead`, pair by pair right, wrong or not reached) name no place and no miss. A challenge never counts toward the best, and today's run never offers one. Unit tests play real catalog runs into a link and back, the order, junk and unpinned photos, the cap, the words and the head to head; component tests play a linked run past the friend's miss to the reply and picture, set bad links aside, send a free run and offer nothing on today's run; e2e on desktop and phone sends a run, follows its link as a friend with *Friend's pick* on the right photo, beats it, sends a reply and the 1080px picture, sets a broken link aside and fits the end buttons on a 320px phone)
- [x] Web: what fools Atlas on Your map: over every Which fooled Atlas? pair, how often you read Atlas's misses right against its own sureness rule, by how far apart the two misses were, from counts the browser keeps (`web/src/lib/game/fooledRead.ts`: `gapRatio` is the larger miss over the smaller, the smaller taken as at least 1 km, and `GAPS` bands it as close (under 3 times), clear (3 to under 10 times) and far apart (10 times or more). Each band keeps only counts: pairs picked, how many you got right and how many Atlas's own pick (the photo it was less sure of) got right. A dead heat (`tooClose`) counts any pick right, so it is kept apart as a count of dead heats and never read as right; a pair Atlas sat out isn't counted, so you and its sureness always play the same pairs; `parseFooledRead` drops counts that can't agree with themselves. `recordFooledRead` adds each pick once as it is made, in free runs, challenges and today's run alike, under `whereabout:fooled-atlas-read`, and a reload of today's run resumes at the next pair, so nothing is counted twice. `components/FooledRead.tsx` shows *What fools Atlas* on Your map once a pair is picked: the headline, who reads Atlas's misses better, the dead heats set aside, and a card per band with a meter each for you and Atlas's sureness, linking to both runs. Picks made before this release weren't kept. Unit tests for the gap, the bands, dead heats, pairs Atlas sat out, junk, keeping and the words; component tests for the chart, picks counted once each in a free run, a dead heat set aside and today's run counted once over a reload; e2e on desktop and phone makes three picks at 320px, leaves mid-run and finds each band's counts from `atlas.json` and the catalog with no sideways scroll; What fools Atlas joins the axe audit after Which fooled Atlas?'s first answer)
- [x] Web: Which fooled Atlas? stamps: *Blind spot* for a run of 10 and *Mind over model* for out-reading Atlas's own sureness over at least 50 pairs, in a group on Stamps with progress (`web/src/lib/stamps.ts`: `loadFooledSources` takes the longest of the free runs' best (`loadBestFooled`, kept after every right pick and never from a challenge) and each run today's Which fooled Atlas? keeps, finished or still going, and every pair from what fools Atlas on Your map (`loadFooledRead`). *Blind spot* is earned at `FOOLED_RUN_STAMP` = 10 picks in a row; *Mind over model* needs `FOOLED_READ_PAIRS` = 50 pairs read and then compares your picks with Atlas's own sureness through `fooledReadLeader`, so the stamp and What fools Atlas always agree, dead heats left out of both; level isn't ahead, and the note gives both counts. The group's intro links to both runs and to Your map. Unit tests for both stamps' progress, the cap, a lead, a tie, a trail, dead heats, and the sources from free runs, a run still going and the read; component tests read both stamps from storage and collect Blind spot from today's run; e2e on desktop and phone follows the intro to Which fooled Atlas?, picks ten pairs right from `atlas.json` and the catalog, finds Blind spot collected with the pairs counted beside Atlas's sureness at 320px, and follows the intro to Your map)

## Milestone 29 — Hedge your bets: put a number on it

A game about the other half of a model's answer: not which country, but how much to believe
each. Four countries and ten chips per photo, scored by a proper scoring rule (the quadratic, or
Brier, score), so going all in only pays when you are that sure and an honest hedge pays best on
average. Atlas bets the same four with its own belief, so every game sets a person's sense of the
odds beside a model's probabilities on the same photos. Still the static site with no accounts.

- [x] Web: Hedge your bets: `/hedge` deals five photos Atlas weighed another country for; each
  offers the photo's country and Atlas's first three others, shuffled by the game's seed and the
  photo, with ten chips to spread by + and − or 1 to 4 and Backspace, and *Bet* (or G) once all
  ten are on. The answer shows your chips and Atlas's on every country as pips, the right one
  marked, and both scores; the end screen totals both sides and keeps the best, shown in the
  Games menu and the controls sheet (`web/src/lib/game/hedge.ts`: `hedgeScore` is
  `500 × (1 + 2q[c] − Σq²)`, refused unless all ten whole chips are on; `atlasChips` reads the
  heatmap belief, or the shortlist without one, renormalised over the four and rounded by
  largest remainder in `toChips`; `hedgeOptions` seeds its shuffle from the game's seed and the
  photo id so a later daily or challenge can deal the same four; a pure `hedgeReducer`, and the
  best under `whereabout:hedge-best`. Unit tests for the rule's ends, its properness at 60%
  sure, refused bets, the rounding, the options on every bundled photo, Atlas's chips, the
  reducer and the best; component tests bet by tap and by key and play a whole game; e2e plays
  five photos by tap and key on desktop and phone, fits a 320px phone, lists and presses every
  key in the controls sheet, and checks axe on the bet and the answer)
- [x] Web: today's Hedge your bets: the same five photos and the same four countries for
  everyone each UTC day, one try, kept after every bet so a reload resumes it, shared as a line
  that names no place, on Today (`/hedge/daily`, `web/src/lib/game/hedgeDaily.ts`:
  `dailyHedgeSeed` hashes `whereabout:hedge:<day>` into one seed that both deals the five photos
  (`dealHedge`) and orders each photo's four countries (`hedgeOptions`), so everyone sees the same
  choices in the same order. Each bet is kept under `whereabout:hedge-daily` as it is placed, and
  `parseHedgeDay` reads back only whole chips, ten a side, and the points the rule gives them;
  `settleHedge` scores each kept bet again with `hedgeResult` once its photo's record arrives, so
  the right country, both scores and Atlas's chips never come from storage. `hedgeReducer`'s start
  takes `from` to resume. The share line is the points beside Atlas's probabilities and a square
  per photo by the chips on the right country (🟩 7 to 10, 🟨 4 to 6, 🟧 1 to 3, 🟥 none), no place
  and no country. `components/Hedge.tsx` takes `daily`: no best, the free game's best untouched,
  and the free and daily pages link to each other. Today lists it from 2026-11-28 with your points
  against Atlas's, which adds a *Beat Atlas* stamp. Unit tests for the deal, the day's options on
  the real catalog, the kept day, its junk, the settling and the share; component tests resume
  after a remount, finish the day and settle a forged one from the photos; e2e on desktop and phone
  plays the day from the free game's link, reloads mid-game, shares, finds the day not dealt again
  with the same countries in the same order, and fits a 320px phone; Today's and Stamps' full days
  seed it; axe on the new page)
- [x] Web: challenge a friend to Hedge your bets: the same five photos and four countries from a
  link, with the sender's chips shown beside yours on each answer, *Send yours back* and a
  head-to-head picture (`web/src/lib/game/hedgeChallenge.ts`: the link is the game's seed in base
  36, the five ids and each bet as one character a country, `0` to `9` and `a` for ten, e.g.
  `?challenge=21i3v9_a1.b2.c3.d4.e5_a000.3331.…`; the seed alone reorders each photo's four
  countries with `hedgeOptions`, so no country rides in the link. `parseHedgeChallenge` takes only
  a 32-bit seed, five different dealt photos and whole bets of ten; `hedgeFriendResult` scores each
  bet again with `hedgeResult` as its record arrives, so the points never come from the link, and a
  bet that no longer fits the countries a photo now offers makes the challenge stale and deals a
  fresh game with a reason. On a challenge every record loads up front for the points to beat and
  the friend's running total; the answer card shows the friend's chips on every country beside
  yours and Atlas's only after you bet. The end says who won, lists the friend's chips on the right
  country, and offers *Send yours back* and a head-to-head of chips on it and points per photo. A
  challenge never counts as a best. Unit tests for the link's round trip and junk, the real deal,
  scoring, staleness, the lines and the head-to-head; component tests answer a challenge, set three
  broken links aside and send a free game; e2e on desktop and phone sends a game, plays it as the
  friend, replies, saves the picture and fits a 320px phone)
- [x] Web: your odds on Your map: over every Hedge your bets photo, how often the country you
  put each share of chips on was the right one, beside Atlas's own, from counts the browser keeps
  (`web/src/lib/game/hedgeOdds.ts`: every country with chips on it falls in one band of `ODDS`,
  1–2, 3–4, 5–7 or 8–10 chips, for you and for Atlas's rounded chips on the same four. A band
  keeps only how many countries were bet on, the chips they held and how many were right;
  `oddsGap` works the expected calibration error out of those, the average gap in points between
  what the chips said and how often they came true, and `parseHedgeOdds` drops counts that can't
  agree with themselves (chips outside a band, not ten a photo, more than one right country a
  photo). `recordHedgeOdds` adds each bet once as it is placed, in free games, challenges and
  today's game, under `whereabout:hedge-odds`; a kept day is never read back. `components/
  HedgeOdds.tsx` shows *Your odds* on Your map once a bet is placed: the headline gap for both
  sides, who reads the odds closer, and a card per band with a bar for how often it was right and
  a tick where its chips said it would be. Bets placed before this release weren't kept. Unit
  tests for the bands, the counts, the gap, the words, junk and keeping; component tests for the
  chart, a free bet landing in its bands and today's game counted once over a reload; e2e on
  desktop and phone bets three photos at 320px, leaves mid-game and finds every band's counts
  from the answer cards with no sideways scroll; Your odds joins the axe audit)
- [x] Web: Hedge your bets stamps: one for a whole game of 4,000 points or more, one for
  out-scoring Atlas's probabilities over at least 25 photos, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: High roller reads the best free game or the most points of a day bet
  through, and Bookmaker compares both sides' points by the game's own quadratic rule over the
  same photos. The bands of your odds can't give points back, so `lib/game/hedgeOdds.ts` now keeps
  `scored`, both sides' points and the photos they cover, added as each bet is placed; reads kept
  before take it back as none scored, and points that can't be right are dropped. Bets before this
  release don't count toward Bookmaker. Both show progress with thousands grouped, the second notes
  both totals, and the group links to both games and to Your map. Unit tests for the stamps, the
  sources, the points and junk; component tests for the group and a day's game collecting High
  roller; e2e on desktop and phone goes all in on five photos from the Stamps link, earns High
  roller, finds both totals on Bookmaker and fits 320px)

## Milestone 30 — Match up: five photos, five places

A game about telling places apart rather than finding one: five photos from five countries of one
continent and the five places they were taken, to pair up. Sweden against Italy, not Sweden against
Peru, so the skill is the small differences in light, building and land within a continent. Atlas
pairs the same board from its own pins by an optimal assignment, so every board shows whether its
pins land nearer the right place than the other four. Still the static site with no accounts.

- [x] Web: Match up: `/match-up` deals three boards, each five photos Atlas pinned from five
  different countries of one continent (a different continent a board while enough have five
  countries) and their five places listed A to E by name; tap a photo then a place, or 1 to 5 then
  A to E, and G locks the board in once every photo has one. The answer marks each pair with its
  real place and Atlas's pairing; a point a right pair, fifteen a game, the best kept and shown in
  the Games menu (`web/src/lib/game/matchUp.ts`: `matchCountries` keeps the photos Atlas pinned, by
  country, into `bundledMatchCountries` at build time; `dealMatch` shuffles continents with five or
  more countries and draws one photo each from five of their countries, never a photo twice, falling
  back to the whole world; `placeOrder` lists the places by name; `atlasMatch` tries all 120
  pairings of five pins with five places and keeps the least total great-circle distance, ties to
  the first; a pure `matchReducer` where pairing a place again moves it and the selection moves to
  the next unpaired photo; the best under `whereabout:match-up-best`. Unit tests for the pool, the
  deal over the real catalog and small pools, the order, Atlas's pairing (including a case where
  each pin's nearest place isn't the best pairing), the reducer and the best; component tests play
  two boards by tap and one by keys, refuse to lock early and keep a better best; e2e on desktop and
  phone opens it from the Games menu, plays three boards against the catalog's real places, finds
  the best in the Games menu and fits a 320px phone; it joins the axe audit paired and answered, the
  controls sheets and the Games menu's 360px check)
- [x] Web: today's Match up: the same three boards for everyone each UTC day, one try, kept after
  every board so a reload resumes it, shared as a square per pair that names no place, on Today
  (`/match-up/daily`; `web/src/lib/game/matchDaily.ts`: `dailyMatchBoards` deals with `dealMatch`
  from a seed hashed from `whereabout:match-up:<day>`; the reducer keeps each locked board's photos
  and both sides' pairs and `start` takes `from` to pick a game back up; `parseMatchDay` reads a
  board back only when both pairings are whole pairings of its own five photos and no photo is on
  two boards; `resumeMatch` keeps kept boards only while they are the boards the day deals in their
  place; `settleMatch` works Atlas's pairs out again from its pins (`atlasPairs`) once a board's
  records arrive; the share is both counts and a row of 🟩/🟥 a board. Today lists it from
  2026-11-30 with a Beat Atlas stamp. Unit tests for the deal, the store and its junk, resuming,
  settling and the share; component tests play two boards across a reload and show a forged kept
  day with Atlas's real pairing; e2e on desktop and phone plays the day across a reload, checks the
  share names no place, shows the day again after a reload, and fits 320px; axe on the new page)
- [x] Web: challenge a friend to Match up: the same boards from a link, with the friend's pairing
  shown beside yours on each answer, *Send yours back* and a head-to-head picture
  (`web/src/lib/game/matchChallenge.ts`: a link of three boards, each five photo ids and a
  pairing as five positions `0`–`4`, the photo whose place each photo was given;
  `parseMatchChallenge` refuses anything but three boards of five different photos, no photo on
  two boards, and a whole pairing, and sets aside one whose photos the game no longer deals;
  `matchChallengeBoards` deals them again with a board's continent when all five share one; the
  friend's right pairs follow from the pairs alone, never from a carried score. On the page the
  header shows the friend's pairs so far and to beat, each answer adds how the friend paired that
  photo by the letter on your screen, the board card their count, and the end who won, a board list
  with the friend's pairs, *Send yours back* and the head-to-head; a challenge never counts as a
  best. Unit tests for the link, its junk, a real catalog deal round-tripped, the friend's lines,
  the outcome, the message and the head-to-head; component tests play a challenge by tap, set two
  broken links aside and send a free game's link; e2e on desktop and phone sends a real game's link,
  plays it as the friend, sends it back with the picture, sets a broken link aside and fits 320px)
- [x] Web: your mix-ups on Match up: on Your map, the places you paired wrong most often against
  each other, with how often Atlas's pins mixed up the same pair, from counts the browser keeps
  (*Places you mix up*; `web/src/lib/game/matchMixUps.ts`: every board is kept once as it locks,
  free games, challenges and today's alike, under `whereabout:match-up-boards`, as its five
  countries in the order shown and both pairings as positions, the newest 200 kept; places are
  read as countries, since a place is one photo and rarely comes back while two countries meet on
  board after board; two countries count as mixed up once on a board when either was given the
  other's place, out of the boards both were on, and the same from Atlas's pairing of that board;
  ties go to the higher share, then the pair Atlas got right. Unit tests for the log, its junk and
  cap, every real catalog deal, a swap counted once and a ring as each of its pairs, the ties and
  the words; component tests for the empty, all-right and mixed-up sections and that the game and
  today's game keep each board once across a reload; e2e on desktop and phone swaps a pair on two
  boards, finds both pairs and Atlas's on Your map and fits 320px; axe on the section)
- [x] Web: Match up stamps: one for a whole game of fifteen, and one for out-pairing Atlas over at
  least ten boards, in a group on Stamps with progress (`web/src/lib/stamps.ts`: Perfect match
  reads the best free game or the most right pairs of a day locked through, and Fine print sums
  both sides' right pairs over the boards the places you mix up keeps (`matchLogTotals`, the
  newest 200), earned once yours are ahead after at least ten; a level count is not ahead. A
  friend's challenge counts toward the boards but never toward Perfect match, as it never counts
  as a best. Both show progress, the second notes both counts, and the group links to both games
  and to Your map. Unit tests for the stamps, a level and a behind count, and the sources; component
  tests for the group and a day's game collecting Perfect match; e2e on desktop and phone pairs a
  whole game right from the Stamps link, earns Perfect match, finds both counts on Fine print and
  fits 320px)

## Milestone 31 — Think like Atlas: read where the model went wrong

A game that turns the guess around: every photo is one Atlas missed by 500 km or more, and the
player pins where *Atlas* guessed. A pin scores by its distance to Atlas's pin, and the rival is
the right answer itself (a pin on the real place scores Atlas's own miss), so the game rewards
reading a model's mistakes rather than the photo alone. Still the static site with no accounts.

- [x] Web: Think like Atlas: `/think-like-atlas` deals five photos Atlas pinned at least
  `THINK_MISS_KM` (500 km) from where they were taken; tap or keyboard-pin the globe where Atlas
  guessed and *Guess* (or G). The answer names Atlas's guessed place and the real one, shows both
  pins, and sets your points against what a pin on the right place scores; the end totals both,
  counts the photos you read nearer Atlas than the truth, and keeps the best, shown in the Games
  menu and the controls sheet (`web/src/lib/game/thinkAtlas.ts`: `thinkIds` picks the photos at
  build time into `bundledThinkIds`; `thinkRound` scores your pin's distance to Atlas's pin and
  the real place's with the main game's `scoreDistance`; a pure `thinkReducer`; the best under
  `whereabout:think-like-atlas-best`. Unit tests for the deal over the real catalog, the scoring,
  the verdicts, the lines, the reducer and the best; component tests guess on Atlas's pin and on
  the real place and play a whole game; e2e on desktop and phone opens it from the Games menu, pins
  near Atlas's real pin on five photos, finds the best in the Games menu, fits a 320px phone, and
  checks the controls sheet and axe on the answer)
- [x] Web: today's Think like Atlas: the same five photos for everyone each UTC day, one try, kept
  after every pin so a reload resumes it, shared as a square per photo that names no place, on Today
  (`/think-like-atlas/daily`; `web/src/lib/game/thinkDaily.ts`: `dailyThinkOrder` shuffles the
  photos to deal by a seed hashed from `whereabout:think-like-atlas:<day>`; each pin is kept under
  `whereabout:think-like-atlas-daily` with both pins and both distances, and `parseThinkDay` works
  every point out again from the distances, so storage can't claim points; the reducer's `start`
  takes `from` to resume. The share is the points, the photos read and a square a photo by points
  (🟩 4,000+, 🟨 2,500+, 🟧 1,000+, 🟥 less), no place. Today lists it from 2026-12-01 against the
  right answer's points, which are Atlas's own score on the photos, adding a *Beat Atlas* stamp.
  Unit tests for the deal, the kept day, forged points, junk, the squares, the share and Today;
  component tests resume after a remount and finish and share the day; e2e on desktop and phone
  plays the day from the free game's link across a reload, shares it, finds it not dealt again and
  fits 320px; Today's and Stamps' full days seed it; axe on the new page)
- [x] Web: challenge a friend to Think like Atlas: the same five photos from a link, the friend's
  distance to Atlas's pin shown beside yours on each answer, *Send yours back* and a head-to-head
  (`web/src/lib/game/thinkChallenge.ts`: the link is the five ids and each pin's distance from
  Atlas's in tenths of a km, e.g. `?challenge=a.b.c.d.e_3201.88.17304.0.44102`;
  `parseThinkChallenge` takes only five different dealt photos and whole tenths up to half the
  Earth's circumference, and sets aside a link whose photos aren't dealt any more; the friend's
  points come from `scoreDistance` on those distances, never from the link. The header shows the
  points to beat and the friend's running total, each answer the friend's distance and points
  after yours, the end who won, a row each, *Send yours back* and the head-to-head picture. A
  challenge never counts as a best. Unit tests for the link, its junk, the real catalog, the points,
  the words and the head-to-head; component tests answer a challenge, set two broken links aside and
  send a free game; e2e on desktop and phone sends a game, plays it as the friend, replies, saves the
  picture, fits 320px and sets a broken link aside)
- [x] Web: how you read Atlas on Your map: over every Think like Atlas photo, how far your pins land
  from Atlas's against how far Atlas was from the truth, by continent
  (`web/src/lib/game/thinkRead.ts`: `recordThinkRead` counts each guess once as it is made, in free
  games, challenges and today's game, under `whereabout:think-like-atlas-read`, as a tally a
  continent of photos, both summed distances and the photos read nearer Atlas than the truth;
  `parseThinkRead` drops a continent whose counts can't agree with themselves.
  `components/ThinkRead.tsx` shows *How you read Atlas* once a photo is guessed: the averages, who
  reads Atlas better, and a card a continent with a bar for each side. Unit tests for adding,
  storing, junk and the words; component tests for the section and that a game, and today's game
  across a reload, count each guess once; e2e on desktop and phone guesses three photos at 320px,
  leaves mid-game and finds each continent's counts with no sideways scroll; axe on the section)
- [x] Web: Think like Atlas stamps: one for a whole game of 20,000 points or more, one for reading
  Atlas better than the right answer over at least 25 photos, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: Model student reads the best free game or the most points of a day
  guessed through; Inside job is earned once your pins' summed distance from Atlas's is less than
  Atlas's summed miss over the same photos, as how you read Atlas keeps them, after at least 25; a
  level sum is not nearer. A friend's challenge counts toward the photos but never toward Model
  student. Both show progress, the second notes both averages, and the group links to both games
  and to Your map. Unit tests for the stamps, level and further, and the sources; a component test
  for the group; e2e on desktop and phone reads a whole game near Atlas's pins from the Stamps
  link, earns Model student, finds both averages on Inside job and fits 320px)

## Milestone 32 — Photo by photo: how early can you tell?

A game about evidence: one country, up to four of its photos, revealed one at a time. Name it after
the first for 4 points, or see another for one point less. Atlas plays the same photos by pooling
its country probabilities across them, so every country shows whether more evidence helps the model
the way it helps a player. Still the static site with no accounts.

- [x] Web: Photo by photo: `/photo-by-photo` deals five countries with four or more photos Atlas
  guessed, each with four of its photos and four names from its continent; *Another photo* (or N)
  shows the next, a name (tap or 1 to 4) scores 4, 3, 2 or 1 by the photos out, a wrong name 0.
  The answer shows all four photos with their places and Atlas's call; the end totals both sides,
  lists each country and keeps the best of 20, shown in the Games menu and the controls sheet
  (`web/src/lib/game/photoByPhoto.ts`: `pbpCountries` picks the countries at build time into
  `bundledPbpCountries` from the photos Name the country could deal; `dealPbp` shuffles countries
  and each one's photos from one seed; `pbpOptions` reuses `nameOptions`; `atlasBlend` pools
  Atlas's probabilities for the four over the photos seen as summed logs, floored at
  `ATLAS_FLOOR`, and `atlasPbp` names the leader at the first photo where it reaches
  `ATLAS_SURE` (60%) or after the last; a pure `pbpReducer`; the best under
  `whereabout:photo-by-photo-best`. Unit tests for the countries over the real catalog, the deal,
  the names, the points, the pooling, Atlas's play on every real country without the answer, the
  reducer and the best; component tests for one photo worth 4, more photos by button and key, a
  right and a wrong name with Atlas's line, and a whole game by keyboard to a best; e2e on desktop
  and phone opens it from the Games menu, names four countries after one to four photos and one
  wrong, finds the best in the Games menu and fits a 320px phone; it joins the axe audit, the
  controls sheets and the Games menu's 360px check)
- [x] Web: today's Photo by photo: the same five countries and photos for everyone each UTC day,
  one try, kept after every country so a reload resumes it, shared as a square per country by the
  photos it took (no place), on Today with a Beat Atlas stamp
  (`/photo-by-photo/daily`; `web/src/lib/game/pbpDaily.ts`: `dailyPbpRounds` deals with `dealPbp`
  from a seed hashed from `whereabout:photo-by-photo:<day>`, which also picks each country's
  names; each country is kept under `whereabout:photo-by-photo-daily` as what each side named and
  after how many photos, and `parsePbpDay` works both sides' points out again, so storage can't
  claim points; `pbpResume` picks a kept day up only while its countries are the day's, in order;
  the reducer's `start` takes `from`. The share is both scores, the countries named from how many
  photos and a square a country by points (🟩 4, 🟨 3, 🟧 2 or 1, 🟥 wrong), no country. Today
  lists it from 2026-12-02 against Atlas's points, adding a *Beat Atlas* stamp. Unit tests for the
  deal, the kept day, forged points, junk, resuming, the squares, the share, the reducer and Today;
  component tests resume after a remount and finish and share the day; e2e on desktop and phone
  plays the day from the free game's link across a reload, shares it, finds it not dealt again and
  fits 320px; Today's and Stamps' full days seed it; axe on the new page)
- [x] Web: challenge a friend to Photo by photo: the same countries and photos from a link with how
  many photos the sender took and whether they were right, shown after yours on each answer, *Send
  yours back* and a head-to-head picture
  (`web/src/lib/game/pbpChallenge.ts`: `?challenge=<seed>_<20 photo ids>_<plays>`, a play being
  the photos out and `r` or `w`; the seed picks the same names through `pbpOptions`; each run of
  four photos must be one dealt country's, so the link names no country and a stale one is set
  aside with a notice; the friend's points come from `pbpPoints`, never the link. Unit tests for
  the link both ways, junk, stale photos, the points, the lines and the head-to-head; component
  tests play a link to its end, send one back and offer one from a free game; e2e on desktop and
  phone sends a link from a free game and plays it in a second page with the same countries,
  photos and names, the sender's play after each answer, and fits 320px)
- [x] Web: how early you call it on Your map: over every Photo by photo country, how many photos
  you took and how often you were right at each count, beside Atlas's pooled calls, by continent
  (`web/src/lib/game/pbpCalls.ts`: each country is counted once as it is named, in a free game,
  a challenge or today's game, under `whereabout:photo-by-photo-calls` as two sides a continent,
  each the names given after one to four photos and how many were right, Atlas's side only on
  countries it played; `parsePbpCalls` drops a continent that isn't in that shape. Your map shows
  the averages and rates, who scores more a country, a table by photos out and a card a continent.
  Unit tests for the counting, the kept tally, junk, the sums and the lines; component tests for
  the empty and filled section and the game's counting; e2e on desktop and phone names two
  countries and finds them on Your map after a reload; axe on the answer and the section)
- [x] Web: Photo by photo stamps: one for a game named right on the first photo every time, and one
  for out-scoring Atlas over at least 25 countries, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *First look* from the best whole game kept, free or today's, at
  `PBP_MAX`; *Quick draw* from how early you call it's counts, your points against Atlas's over
  at least `PBP_CALL_COUNTRIES` (25) countries, a country Atlas sat out scoring it nothing and
  level not ahead; `loadPbpSources` reads both, a challenge counting toward the countries only.
  Unit tests for both stamps' progress, notes and edges and for the sources; a component test for
  the group, its links and progress; e2e on desktop and phone plays a perfect game from the
  group's link and finds First look earned and five countries counted)

## Milestone 33 — Push your luck: continent, country, pin

A game about knowing when to stop: one photo, three questions, each riskier and worth more. Name
the continent to put 1,000 in the pot; then bank it or go on to name the country (the pot grows to
3,000) and, past that, drop a pin (the pot plus the pin's points if it lands within 1,000 km). A
wrong answer at any step loses the whole pot. Atlas plays the same photo from its own belief, going
on only while it is sure enough of the next answer, so every photo shows whether its confidence is
worth betting on. Still the static site with no accounts.

- [x] Web: Push your luck: `/push-your-luck` deals five photos Atlas guessed; name the continent
  from those the game deals, then *Bank* or *Go on* to the country from four on that continent,
  then *Bank* or *Go on* to a pin on the globe; the answer shows the pot, the real place and
  Atlas's run on the same photo (continent and country from its belief, going on only past a set
  sureness, and its own pin); five photos a game, best kept, in the Games menu and the controls
  sheet
  (`web/src/lib/game/pushLuck.ts`: `luckIds` deals photos Name the country could deal that Atlas
  guessed; `luckContinents` offers the continents a game deals; a photo's play is the steps
  answered, whether the last was right and the pin's distance, and `luckPoints` pays 1,000, 3,000
  or 3,000 plus the pin's points within `PIN_KM`; `atlasLuck` sums Atlas's belief by continent,
  goes on to the country at `ATLAS_GO` (60%) of the four and pins at `ATLAS_PIN` (50%) overall; a
  pure `luckReducer`; the best under `whereabout:push-your-luck-best`. A reveal with no pin now
  frames the real place at a country's breadth (`LONE_TRUTH_KM`) rather than zoomed all the way
  in. Unit tests for the points, the photos, Atlas's run at every stop and on every real photo,
  the reducer, the words and the best; component tests bank, lose, pin the real place and play a
  game by keyboard; e2e on desktop and phone opens it from the Games menu, pins, banks, loses a
  pot, finds the best in the Games menu and fits a 320px phone; axe on its screens, the controls
  sheets and the Games menu's 360px check)
- [x] Web: today's Push your luck: the same five photos for everyone each UTC day, one try, kept
  after every photo so a reload resumes it, shared as a square per photo by how far it went, on
  Today with a Beat Atlas stamp
  (`/push-your-luck/daily`; `web/src/lib/game/luckDaily.ts`: `dailyLuckOrder` shuffles the photos
  by a seed hashed from `whereabout:push-your-luck:<day>`, which also picks each photo's names;
  each photo is kept under `whereabout:push-your-luck-daily` as each side's play and pins, and
  `parseLuckDay` works the points and a pin's rightness out again from them; `luckResume` picks a
  day up only while its photos are the day's, in order. The share is both scores, the photos
  taken all the way and a square a photo (🟩 a pin that paid, 🟨 the country banked, 🟧 the
  continent banked, 🟥 a lost pot). Today lists it from 2026-12-03, a day after Photo by photo,
  against Atlas's points, adding a *Beat Atlas* stamp. Unit tests for the deal, the kept day,
  forged points, junk, resuming, the squares, the share and Today; component tests resume after a
  remount and finish and share the day; e2e on desktop and phone plays the day from the free
  game's link across a reload, shares it, finds it not dealt again and fits 320px; Today's and
  Stamps' full days seed it; axe on the new page)
- [x] Web: challenge a friend to Push your luck: the same photos from a link with how far the
  sender went and what they banked, shown after yours on each answer, *Send yours back* and a
  head-to-head picture
  (`web/src/lib/game/luckChallenge.ts`: `?challenge=<seed>_<5 photo ids>_<plays>`, a play being
  `1r`/`1w`/`2r`/`2w` for a run that stopped at the continent or country, or `p` and the pin's
  distance in tenths of a km; the seed gives the same names through `luckOptions`; the points and
  a pin's rightness come from the play, never the link; a stale link is set aside with a notice.
  Unit tests for the link both ways, junk, stale photos, pins either side of 1,000 km, the points,
  the lines and the head-to-head; component tests play a link to its end, send one back, set a
  broken one aside and offer one from a free game; e2e on desktop and phone sends a link from a
  free game and plays it in a second page with the same photos and names, the sender's run after
  each answer, and fits 320px)
- [x] Web: when to stop on Your map: over every Push your luck photo, how often going on paid at
  each step, yours beside Atlas's, and what banking at each step would have scored
  (`web/src/lib/game/luckStops.ts`: each photo is counted once as it ends, in a free game, a
  challenge or today's game, under `whereabout:push-your-luck-stops` as two sides, each the photos,
  right continents, photos taken on to the country with their right names and the points they
  ended with, and the same for pins; `parseLuckStops` refuses counts that can't happen. Your map
  shows what each side kept, the continents named, and at each step how often going on was
  chosen and right and its points beside banking. Unit tests for the counting, the kept tally,
  junk, the steps, the totals and the lines; component tests for the empty and filled section and
  the game's counting; e2e on desktop and phone plays two photos and finds them on Your map after
  a reload; axe on the section)
- [x] Web: Push your luck stamps: one for a game where every photo went all the way and paid, and
  one for out-banking Atlas over at least 25 photos, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *All in* from the most photos a whole game took to a pin that paid,
  kept for free games under `whereabout:push-your-luck-paid` (`rememberLuckPaid`) and worked out
  from today's games played through; *House edge* from when to stop's counts, the points you kept
  against Atlas's over at least `LUCK_STOP_PHOTOS` (25) photos, a photo Atlas sat out keeping it
  nothing and level not ahead; `loadLuckSources` reads both, a challenge counting toward the photos
  only. Unit tests for both stamps' progress, notes and edges, the kept count and the sources;
  component tests for the group, its links and progress and for a game pinned all the way being
  kept; e2e on desktop and phone plays a game pinned all the way from the group's link and finds
  All in earned and five photos counted)

## Milestone 34 — Second opinion: Atlas pins first

A game about working with the model instead of against it: Atlas drops its pin first, in plain
sight on the globe, with how sure it was of its country. Keep its pin with one press, or move
yours to where you think the photo really is. Your pin scores on the main game's curve against
Atlas's, so every photo shows whether your second opinion helped the model or talked it out of a
good answer. Still the static site with no accounts.

- [x] Web: Second opinion: `/second-opinion` deals five photos Atlas guessed; its pin stands on the
  globe from the start, with the country it picked and how sure it was; *Keep Atlas's pin* (or K)
  or drop your own and *Guess*; the answer shows both pins against the real place, who was nearer
  and by how much; the end totals you against Atlas, counts the pins you moved and how many of
  them helped, and keeps the best of 25,000, in the Games menu and the controls sheet
  (`web/src/lib/game/secondOpinion.ts`: `secondIds` deals every photo Atlas pinned into
  `bundledSecondIds`; `atlasPick` reads the country Atlas gave the most, or its confidence when it
  listed none; `secondRound` scores your pin and Atlas's on `scoreDistance`, a kept pin exactly as
  Atlas's; `helped` and `hurt` need `LEVEL_KM` (1 km) either way, so a pin a few hundred metres
  off never reads "0 m nearer"; a pure `secondReducer`; the best under
  `whereabout:second-opinion-best`. The globe takes an `atlasPin` it draws while guessing and turns
  to face. Unit tests for the deal over the real catalog, the pick, the scoring, the reducer, the
  words and the best; component tests for Atlas's pin and pick, keeping by button, guessing by key
  and a whole game by keyboard to a best; e2e on desktop and phone opens it from the Games menu,
  moves three pins and keeps two, finds the best in the Games menu, presses K from the controls
  sheet and fits a 320px phone; axe on its first screen and an answer, the controls sheets and the
  Games menu's 360px check)
- [x] Web: today's Second opinion: the same five photos for everyone each UTC day, one try, kept
  after every photo so a reload resumes it, shared as a square per photo (kept, moved nearer,
  moved further), on Today with a Beat Atlas stamp
  (`/second-opinion/daily`; `web/src/lib/game/secondDaily.ts`: `dailySecondOrder` shuffles the
  photos Atlas pinned by a seed hashed from `whereabout:second-opinion:<day>`; each photo is kept
  under `whereabout:second-opinion-daily` as both pins, whether yours was kept and both distances,
  and `parseSecondDay` works both scores out again from the distances and refuses a kept pin that
  isn't Atlas's own at Atlas's distance; `secondResume` picks a day up only while its photos are
  the day's, in order. The share is both scores, the pins moved and how many landed nearer, and a
  square a photo (🟦 kept, 🟩 nearer, 🟥 further, 🟨 level). Today lists it from 2026-12-04, a day
  after Push your luck, against Atlas's points, adding a *Beat Atlas* stamp. Unit tests for the
  deal, the kept day, forged scores, junk, resuming, the squares, the share and Today; component
  tests resume after a remount and finish and share the day; e2e on desktop and phone plays the
  day from the free game's link across a reload, shares it, finds it not dealt again and fits
  320px; Today's and Stamps' full days seed it; axe on the new page)
- [x] Web: challenge a friend to Second opinion: the same photos from a link with whether the
  sender kept or moved Atlas's pin and how far theirs landed, shown after yours on each answer,
  *Send yours back* and a head-to-head picture
  (`web/src/lib/game/secondChallenge.ts`: the link is the five photos and each pin's distance from
  the real place in tenths of a kilometre, with a `k` in front of a kept pin, e.g.
  `?challenge=wm077.wm003.wm104.wh012.wm150_k3201.88.k17304.0.44102`; the points to beat are
  worked out from the distances on `scoreDistance`, never carried; `secondFriendWords` sets the
  friend's pin against Atlas's on the same photo, level within `LEVEL_KM`; a malformed link or
  one whose photos aren't dealt any more is set aside for a fresh game with a notice. The head to
  head is points and kept or moved a photo. Unit tests for the link, forged and junk links, the
  scores, the words, the message and the head to head; component tests play a friend's five,
  refuse two bad links and send a free game's link; e2e on desktop and phone sends a link from a
  free game, plays it in a second browser, sends one back and fits 320px)
- [x] Web: when to overrule on Your map: over every Second opinion photo, how often moving Atlas's
  pin helped, by how sure Atlas was and by continent, beside what keeping every pin would have
  scored
  (`web/src/lib/game/secondOverrule.ts`: each photo is counted once as it is answered, in a free
  game, a challenge or today's game, under `whereabout:second-opinion-overrule` as a tally per
  sureness band (Your trust's `SURENESS`, read from `atlasPick`) and per continent: photos, pins
  moved, nearer and further by `LEVEL_KM`, Atlas's points over every photo (keeping every pin) and
  both sides' points over the moved photos alone, so your points follow and a kept pin can't
  differ from Atlas's; `parseOverrule` refuses counts that can't happen. Your map shows the
  headline against keeping, whether overruling has paid, and a card per band and continent played.
  Unit tests for the counting, the totals, the words, junk and impossible counts; component tests
  for the empty and filled section and the game's counting; e2e on desktop and phone moves one pin
  and keeps one, then finds both on Your map after a reload; axe on the section)
- [x] Web: Second opinion stamps: one for a game where every pin you moved landed nearer than
  Atlas's, and one for out-scoring Atlas over at least 25 photos, in a group on Stamps with
  progress
  (`web/src/lib/stamps.ts`: *Good call* needs `SECOND_SHARP_MOVES` (3) pins moved in one whole free
  game or day's game, every one nearer than Atlas's by `helped`, so keeping all five can't earn it;
  `sharpMoves` in `secondOpinion.ts` counts a game's moved pins, or none once one lands level or
  further, and free games keep the most under `whereabout:second-opinion-sharp` while days are
  worked out from what they keep. *Overruled* reads When to overrule's tally over at least
  `SECOND_OVERRULE_PHOTOS` (25) photos, your points against Atlas's (keeping every pin), level not
  ahead. A friend's challenge counts toward the photos only. Unit tests for the counting, junk
  storage, both stamps and the loaders; component tests for the group and the free game's count;
  e2e on desktop and phone plays a game from the Stamps link and finds both stamps' progress)

## Milestone 35 — Same country?: tell two places apart

A quick game about the borders a photo can and can't show: two photos side by side, one call,
same country or two. The "different" pairs are neighbours from one continent, so the game is about
what really changes at a border (road markings, signs, building styles, the light) rather than
deserts against glaciers. Atlas makes the same call from its own country picks, so every answer
shows whether the model would have told the two places apart. Still the static site with no
accounts.

- [x] Web: Same country?: `/same-country` deals eight pairs, half two photos of one country and
  half two from different countries of one continent, in a shuffled order; *Same country* (or S)
  or *Different countries* (or D); the answer names both places and Atlas's call from its own
  country picks; the end sets your right calls against Atlas's and keeps the best of eight, in the
  Games menu and the controls sheet
  (`web/src/lib/game/sameCountry.ts`: `sameCountries` keeps photos Atlas named a country for in a
  country with a continent, shipped to the page as id → country (`bundledSameCountries`, a few
  bytes a photo); `dealSamePairs` deals one-country pairs from countries with two photos left and
  two-country pairs from one continent, keeping a country's last two photos for a one-country pair
  where it can, and fills in with the other kind when one runs out; Atlas calls "same" when
  `atlasPick` gave both photos one country and sits out a pair where it named none; a pure
  `sameReducer`; the best under `whereabout:same-country-best`, whole games only. Unit tests for
  the pool and the deal over the real catalog, the judging, the reducer and junk bests; component
  tests for the first screen, a wrong call's answer, a whole game by keyboard to a best and an
  empty pool; e2e on desktop and phone opens it from the Games menu, plays eight pairs by button
  and key to a best shown in the Games menu, presses S and D from the controls sheet and fits a
  320px phone; axe on its first screen and the 360px Games menu check)
- [x] Web: today's Same country?: the same eight pairs for everyone each UTC day, one try, kept
  after every call so a reload resumes it, shared as a square per pair (right or wrong, and
  whether Atlas was), on Today with a Beat Atlas stamp
  (`/same-country/daily`; `web/src/lib/game/sameDaily.ts`: `dailySamePairs` runs the free game's
  `dealSamePairs` on `mulberry32` seeded from `whereabout:same-country:<day>`; each call is kept
  under `whereabout:same-country-daily` as the pair's ids, where its photos were taken, the call
  and Atlas's picks, and `sameDayResults` judges every one again with `judgeSame`, so no verdict is
  read back; `parseSameDay` refuses junk and a photo twice, and `sameResume` picks a day up only
  while its pairs are the day's in order and its countries the catalog's. The reducer's `start`
  takes the calls already made. The share is your score, a square a pair, a row for Atlas (⬜ where
  it sat out) and its tally. Today lists it from 2026-12-05, a day after Second opinion, set
  against Atlas only when it played all eight, adding a *Beat Atlas* stamp. Unit tests for the
  deal, the kept day, forged verdicts and countries, junk, resuming, the squares, the share, the
  reducer's resume and Today; component tests resume after a remount and finish and share the day;
  e2e on desktop and phone plays the day from the free game's link across a reload, shares it,
  finds it not dealt again and fits 320px; Today's and Stamps' full days seed it; axe on the new
  page)
- [x] Web: challenge a friend to Same country?: the same pairs from a link with the sender's calls,
  shown after yours on each answer, *Send yours back* and a head-to-head picture
  (`web/src/lib/game/sameChallenge.ts`: the link is the sixteen photo ids in order, two to a pair,
  and a letter a call, `s` or `d`; `parseSameChallenge` reads whether each pair was one country
  from the game's own pool (`bundledSameCountries`), never from the link, so the friend's right
  calls are worked out, and turns away a short or repeated list, other letters and photos no longer
  dealt. The friend's call shows on each answer card once you've called, their running tally beside
  yours, both rows of ticks at the end, and the head-to-head picture is a call and a tick a pair. A
  challenge is never a best. Unit tests for the link, forged and stale links, the catalog round
  trip, the tallies, the message and the picture; component tests play a challenge to the end and
  send one back, set broken links aside and challenge from a free game; e2e on desktop and phone
  sends a link from one browser, plays it in another, sends one back and fits 320px)
- [x] Web: where borders blur on Your map: over every Same country? pair, how often you and Atlas
  told neighbours apart, by continent and by kind of pair (one country or two)
  (`web/src/lib/game/sameBorders.ts`: each pair is counted once as it is called, in a free game, a
  challenge or today's game, under `whereabout:same-country-borders` as a tally per kind and per
  continent (`pairContinent`, both photos' continent): pairs, your right calls, the pairs Atlas
  played and its right calls, and your right calls over those same pairs, so the verdict sets you
  beside Atlas on the pairs you both played; `parseBorders` refuses counts that can't happen. Your
  map's *Where borders blur* shows the headline and verdict, a card per kind saying which way the
  wrong calls went (one country taken for two, two neighbours taken for one) and a card per
  continent. Unit tests for the counting, the continents, storage, junk and impossible counts and
  the words; component tests for the empty and filled section and the game's counting across a
  whole game and a resumed day; e2e on desktop and phone calls one pair right and one wrong, then
  finds both on Your map after a reload; axe on the section)
- [x] Web: Same country? stamps: one for a perfect game of eight, and one for out-calling Atlas
  over at least 40 pairs, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *Border sense* takes the most right calls of the free game's best
  (`whereabout:same-country-best`, whole games only) or a whole day's game judged again from its
  kept calls with `sameDayResults`, so a forged verdict can't earn it. *Border guard* reads Where
  borders blur's total over at least `SAME_BORDER_PAIRS` (40) pairs and sets your right calls
  against Atlas's on the pairs it played (`rightWhereAtlas` against `atlasRight`), level not ahead.
  A friend's challenge counts toward the pairs only. No new storage. Unit tests for both stamps,
  forged counts and the loader; a component test for the group; e2e on desktop and phone plays a
  perfect game from the Stamps link and finds Border sense earned and the pairs counted)

## Milestone 36 — Find the country: one name, four photos

Name the country turned around: the country is named and four photos are shown, three of them from
its neighbours on the same continent, and you tap the one taken there. It asks what a place looks
like rather than where a picture is, and Atlas plays from its own country weights on each photo, so
every round shows whether the model would have found the country among its neighbours. Still the
static site with no accounts.

- [x] Web: Find the country: `/find-country` deals eight rounds, each a country named and four
  photos from four countries of its continent, one of them the country named; tap a photo (or 1 to
  4); the answer rings the right photo, names every photo's country and shows Atlas's tap; the end
  sets your rounds against Atlas's and keeps the best of eight, in the Games menu and the controls
  sheet
  (`web/src/lib/game/findCountry.ts`: `dealFindRounds` deals from Same country?'s pool
  (`bundledSameCountries`, photos Atlas named a country for), names a country again only once every
  other has had a turn and draws the other photos from the neighbours with the most photos left, so
  no country runs dry early; `atlasFind` taps the photo where `atlasWeight` (the named country's
  weight among Atlas's top countries) is highest and sits out where none lists it; `judgeFind`
  refuses a round without exactly one photo of the country; a pure `findReducer`; the best under
  `whereabout:find-country-best`, whole games only. Unit tests for the deal over the real catalog,
  Atlas's tap, the judging, the reducer and junk bests; component tests for the first screen, a
  wrong tap's answer, a whole game by keyboard to a best and an empty pool; e2e on desktop and
  phone opens it from the Games menu, plays eight rounds by tap and key to a best shown in the
  Games menu, presses 1 to 4 from the controls sheet and fits a 320px phone; axe on its first
  screen and the 360px Games menu check)
- [x] Web: today's Find the country: the same eight rounds for everyone each UTC day, one try, kept
  after every tap so a reload resumes it, shared as a square per round (right or wrong, and whether
  Atlas was), on Today with a Beat Atlas stamp
  (`web/src/lib/game/findDaily.ts`: `dailyFindRounds` runs the free deal from a seed of the day's
  own; each tap is kept as the round's country, photos, where they were taken, the tap and the
  weight Atlas gave the named country on each photo, and judged again by `judgeFindWeights` rather
  than read back; `findResume` resumes only the day's rounds in order with the catalog's
  countries; `/find-country/daily` with *Free games* / *Today's game* links between the pages;
  Today lists it from 2026-12-06, set against Atlas when it played every round. Unit tests for the
  day's deal over the real catalog, keeping, re-judging, junk, resuming and the share; component
  tests for a reload mid-day and a whole day to its share; e2e on desktop and phone plays the day
  through a reload to the share and fits a 320px phone; axe on its first screen)
- [x] Web: challenge a friend to Find the country: the same rounds from a link with the photo the
  sender tapped in each, shown after yours on each answer, *Send yours back* and a head-to-head
  picture
  (`web/src/lib/game/findChallenge.ts`: the link names each round's country and four photos in
  order, then a digit 1 to 4 a tap; `parseFindChallenge` reads which photo was taken in the named
  country from the catalog, never the link, and sets aside a cut-short or repeated link as
  malformed and one whose photos aren't dealt, or no longer hold exactly one photo of the country,
  as missing; `findFriendTap`, `findChallengeScore`, the message, the end line and
  `findHeadToHead`; a challenge never counts as a best. Unit tests for the link over the real
  catalog, junk links, the taps, the message and the head-to-head; component tests for a whole
  challenge to *Send yours back*, two broken links and a free game's link; e2e on desktop and phone
  sends a game to a friend's browser, plays it back to the head-to-head and fits a 320px phone, and
  a broken link deals a fresh game)
- [x] Web: who you mistake for whom on Your map: over every Find the country round, the countries
  you tapped instead of the one named (and Atlas's), most common first, and how often each country
  was found
  (`web/src/lib/game/findMixUps.ts`: every round is kept once as it is tapped, in a free game, a
  challenge or today's, as the country named, the four photos' countries and both taps as
  positions, the newest 400 kept; `findMixUps` counts each country tapped instead of the one named
  out of the rounds that set the two together, for you or for Atlas, most often first;
  `findCountryTallies` lists each named country hardest for you first; `findVerdict` sets you
  beside Atlas over the rounds it played. Unit tests for the log over the real deal, junk, the
  cap, both sides' lists and the lines; component tests for both lists, the countries' *Show all*,
  no mistakes yet and junk storage, and FindCountry keeps a round once through a reload; e2e on
  desktop and phone plays two rounds, finds the wrong tap on Your map, survives a reload and fits
  the page; axe on Find the country's answer and the new section)
- [x] Web: Find the country stamps: one for a perfect game of eight, and one for out-finding Atlas
  over at least 40 rounds, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *Pathfinder* takes the most finds of the free game's best
  (`whereabout:find-country-best`, whole games only) or a whole day's game judged again from its
  kept taps with `findDayResults`, so a forged verdict can't earn it. *Scout* reads Who you mistake
  for whom's totals over at least `FIND_STAMP_ROUNDS` (40) rounds and sets your finds against
  Atlas's on the rounds it played (`foundWhereAtlas` against `atlasFound`), level not ahead. A
  friend's challenge counts toward the rounds only. No new storage. Unit tests for both stamps,
  forged counts and the loader; a component test for the group; e2e on desktop and phone plays a
  perfect game from the Stamps link and finds Pathfinder earned and the rounds counted; the Stamps
  e2e's seeded day now misses one round so it stays short of Pathfinder)

## Milestone 37 — Next door: which place is nearest?

A game about distance rather than names: one photo and three more, and you tap the one taken
nearest to it. The other two are clearly further off but mostly on the same continent, so Lisbon's
neighbour in Seville is set against Stockholm and Kraków, and the skill is reading how far apart two
places look. Atlas plays from its own pins, so every round shows whether the model's sense of place
would have found the neighbour. Still the static site with no accounts.

- [x] Web: Next door: `/next-door` deals eight rounds, each a photo ringed as *This one* and three
  photos to pick from; tap one (or 1 to 3); the answer rings the nearest, gives each photo's
  distance (in the player's units) and place and shows Atlas's tap; the end sets your rounds
  against Atlas's and keeps the best of eight, in the Games menu and the controls sheet
  (`web/src/lib/game/nextDoor.ts`: `nextDoorSets` makes one set per photo Atlas pinned at build
  time, a neighbour from its `NEAR_RANK` (6) nearest, none under `MIN_NEAR_KM` (10 km), and two
  photos at least `MIN_RATIO` (1.5) times as far and `MIN_GAP_KM` (300 km) further, from the same
  continent where two exist, seeded by the photo's id and listed in id order so the page carries
  no answer; `dealNextDoor` never shows a photo twice in a game; `atlasNextDoor` taps the photo it
  pinned nearest its pin for the first and sits out without all four pins; `judgeNextDoor` judges
  from the records' real places and refuses a dead heat; a pure `nextDoorReducer`; the best under
  `whereabout:next-door-best`, whole games only. Unit tests for the sets over the real catalog,
  the deal, Atlas's tap, the judging, the reducer and junk bests; component tests for the first
  screen, a wrong tap's answer, miles, a whole game by keyboard to a best and an empty pool; e2e
  on desktop and phone opens it from the Games menu, plays eight rounds by tap and key to a best
  shown in the Games menu, presses 1 to 3 from the controls sheet and fits a 320px phone; axe on
  its first screen and the 360px Games menu check)
- [x] Web: today's Next door: the same eight rounds for everyone each UTC day, one try, kept after
  every tap so a reload resumes it, shared as a square per round (right or wrong, and whether Atlas
  was), on Today with a Beat Atlas stamp
  (`web/src/lib/game/nextDoorDaily.ts`: `dailyNextDoorRounds` runs the free deal over the build's
  sets from a seed of the day's own; each tap is kept as the round's photos, where they were taken,
  the tap and Atlas's pins for them, and judged again by `judgeNextDoor` rather than read back;
  the page ships no coordinates, so `nextDoorKept` keeps only the day's rounds in order and
  `nextDoorResume` resumes them once the fetched records agree with every kept place and pin;
  `/next-door/daily` with *Free games* / *Today's game* links between the pages; Today lists it
  from 2026-12-08, set against Atlas when it played every round. Unit tests for the day's deal over
  the real catalog, keeping, re-judging, junk, resuming against records and the share; component
  tests for a reload mid-day, a forged kept place starting the day afresh and a whole day to its
  share; e2e on desktop and phone plays the day through a reload to the share and fits a 320px
  phone; axe on its first screen)
- [x] Web: challenge a friend to Next door: the same rounds from a link with the photo the sender
  tapped in each, shown after yours on each answer, *Send yours back* and a head-to-head picture
  (`web/src/lib/game/nextDoorChallenge.ts`: the link is each round's photo and its three in the
  order shown, then a digit a tap; `parseNextDoorChallenge` takes only rounds that are one of the
  build's `nextDoorSets`, thirty-two different photos, else a fresh game with a notice; the page
  ships no coordinates, so `nextDoorFriendTap` judges the sender's tap by the friend's own judged
  round's answer and the sender's tally counts only rounds played; a challenge never counts as a
  best. Unit tests for the link, a real-catalog round trip, junk and undealt rounds, the taps,
  the outcome words, the message and the head-to-head; component tests for a whole challenge to
  *Send yours back*, two broken links and a free game's link; e2e on desktop and phone plays a
  game, opens its link in a second 320px browser, plays it to the reply, and a broken link)
- [x] Web: your sense of distance on Your map: over every Next door round, how often you found the
  neighbour by how far away it was (under 300 km, 300 to 1,000 km, further), beside Atlas, and
  how often a decoy from another continent fooled you
  (`web/src/lib/game/nextDoorSense.ts`: every round is kept once as it is tapped, in a free game,
  a challenge or today's, as the neighbour's distance in whole km, its position, which other
  photos came from another continent than the first (by `continentOf`, an unknown continent never
  counts) and both taps, the newest 400 kept under `whereabout:next-door-rounds`; `nextDoorBands`
  tallies each band by the neighbour's own distance, `awayDecoys` counts the rounds with a photo
  from elsewhere and the taps it drew, and `nextDoorVerdict` sets you beside Atlas over the rounds
  it played, with `foundWhereAtlas` ready for the stamps. Band names follow the player's units.
  Unit tests for the log over the real deal (no photo id stored), junk, the cap, the bands, the
  totals and every line; component tests for the section, junk storage and miles, and NextDoor
  keeps a round once; e2e on desktop and phone plays two rounds, finds them banded on Your map,
  survives a reload and fits the page; axe on the new section)
- [x] Web: Next door stamps: one for a perfect game of eight, and one for out-finding Atlas over at
  least 40 rounds, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *Good neighbour* takes the most neighbours found of the free game's
  best (`whereabout:next-door-best`, whole games only) or a whole day's game judged again from its
  kept places with `nextDoorDayResults`, so a forged verdict can't earn it. *Surveyor* reads Your
  sense of distance's totals over at least `NEXT_DOOR_STAMP_ROUNDS` (40) rounds and sets your
  finds against Atlas's on the rounds it played (`foundWhereAtlas` against `atlasFound`), level
  not ahead. A friend's challenge counts toward the rounds only. No new storage. Unit tests for
  both stamps, forged counts and the loader; a component test for the group; e2e on desktop and
  phone plays a perfect game from the Stamps link and finds Good neighbour earned and the rounds
  counted; the Stamps e2e's seeded day now misses one round so it stays short of Good neighbour)

## Milestone 38 — How far to the sea?: read the coast in a photo

A game about one number every place has: how far it is from the sea. Salt-bleached harbours,
river plains, high steppe and mountain valleys all say something about it, and the model never
sees that number, only where it thinks the photo was taken. The truth is measured at build time to
the nearest coastline of Natural Earth's 1:50m land (public domain), and Atlas plays from the same
measure of its own pin. Still the static site with no accounts.

- [x] Web: How far to the sea?: `/to-the-sea` deals six photos, each called as one of four bands
  (on the coast under 10 km, near the sea 10 to 100 km, inland 100 to 500 km, far inland over
  500 km, in the player's units) by tap or 1 to 4; the answer lights the spot's band with your
  call and Atlas's pin on it and gives both distances; the end sets you against Atlas and keeps
  the best of six, in the Games menu and the controls sheet
  (`web/src/lib/seaDistance.ts`: `kmToSea` finds the nearest point on every coastline segment in
  a flat projection centred on the point, measures it back with haversine, wraps the antimeridian
  and skips segments whose latitude alone is further than the best so far.
  `web/src/lib/game/toTheSea.ts`: `seaMap` keeps photos clear of every band edge by
  `EDGE_MARGIN` (1.25×) either side, to a tenth of a km, with Atlas's pin measured the same way
  (`bundledSea`, server-only, so the 0.5 MB of shapes never reach the browser); `dealSea` draws
  each photo's band by a fair die over the bands with photos left, so "always the coast" scores
  about a quarter though most catalog photos are coastal; a pure `seaReducer`; the best under
  `whereabout:to-the-sea-best`, whole games only. Unit tests for the measure on made-up coasts,
  the antimeridian and real coasts, the bands, edges and spans in km and miles, the map over the
  real catalog, the deal's evenness, judging, the reducer, the words and junk bests; component
  tests for the first screen, a wrong call's answer, a whole keyed game to a best, Atlas without a
  pin, miles and an empty deck; e2e on desktop and phone opens it from the Games menu, plays six
  photos by tap and key to a best shown in the Games menu, presses 1 to 4 from the controls sheet
  and fits a 320px phone; axe on its first screen and the 360px Games menu check)
- [x] Web: today's How far to the sea?: the same six photos for everyone each UTC day, one try,
  kept after every call so a reload resumes it, shared as a square per photo (right, a band off,
  further off, and Atlas's), on Today with a Beat Atlas stamp
  (`web/src/lib/game/seaDaily.ts`: `dailySeaOrder` is the free game's `dealSea` on a seed hashed
  from the UTC day; each call is kept under `whereabout:to-the-sea-daily` as the photo, the band
  and the two distances it was judged on, and judged again with `judgeSea` on every read, so a
  stored verdict counts for nothing; `seaResume` takes the kept calls only while they are the
  day's photos in order with the page's own distances, else the day starts afresh; `seaSquare`
  marks 🟩 right, 🟨 a band off, 🟥 further off, ⬜ no pin. `/to-the-sea/daily` reuses the game
  with `daily`, no best, links free and daily games both ways and ends in the shared day result.
  Today lists it from 2026-12-10, against Atlas when it pinned all six, which adds a Beat Atlas
  stamp. Unit tests for the deal, judging, resume against forged distances and order, the kept
  shape and the share; Today tests; component tests for a resumed and finished day and a forged
  one; e2e on desktop and phone plays the day with a reload mid-game, checks the share and fits a
  320px phone; axe on its first screen)
- [x] Web: challenge a friend to How far to the sea?: the same six photos from a link with the
  sender's band on each, shown after yours on each answer, *Send yours back* and a head-to-head
  picture
  (`web/src/lib/game/seaChallenge.ts`: the link is the six ids and a digit a band, 1 coast to 4
  far inland, e.g. `?challenge=<ids>_312441`; `parseSeaChallenge` takes it only as six different
  own keys of the page's `SeaMap`, else a fresh game with a notice. The sender's score is never
  carried: `seaFriendCall` judges each digit against the photo's own distance, and
  `seaChallengeScore` counts it over the photos played so far. The answer card marks *Friend* on
  the band row with their tally, the end lists both calls a row, and *Send yours back* and the
  head-to-head picture (`seaHeadToHead`, band names and ticks only) come from the same module; a
  challenge never sets a best. Unit tests for the link, the judging, the words and the picture;
  component tests for a whole challenge, broken links and the free game's link; e2e on desktop and
  phone sends a game, answers it, sends one back and saves the head to head)
- [x] Web: your sense of the sea on Your map: over every call, how often you put each band right
  beside Atlas, and whether you lean coastward or inland (the calls a band or more off, by side)
  (`web/src/lib/game/seaSense.ts`: every call, free, challenge or today's, is kept once as it is
  made, as three band numbers (the photo's, yours, Atlas's pin's or null), newest 400; never a
  photo, a place or a distance. `SeaSense` on Your map sets each band's right calls beside Atlas's
  and says which way the misses lean. Unit tests for the log, the tallies and the words; component
  tests for the section and for keeping each call once; e2e on desktop and phone plays two calls,
  checks the bands and the lean through a reload and the page width; axe on the section)
- [x] Web: a practice game of How far to the sea? dealt from the band you miss most, linked from
  Your sense of the sea
  (`seaPractice` picks the band you miss most, ties to the worse rate, and the band you most often
  call it instead, ties to the nearer; `dealSeaPractice` deals three from each, shuffled together,
  at `/to-the-sea/practice`, offered on Your map only when the deck has three in both. A practice
  game keeps no best and offers no challenge, and says so when there is nothing to practise. Unit
  tests for the pick, the ties and the deal; component tests for the link and a whole practice
  game; e2e on desktop and phone follows the link from Your map and plays it; axe on its screen)
- [x] Web: How far to the sea? stamps: *Shoreline* for a whole game right, and *Tide reader* for
  out-calling Atlas over at least 40 photos, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *Shoreline* takes the most right of the free game's best
  (`whereabout:to-the-sea-best`, whole games only) or a whole day's game judged again from its kept
  distances with `seaDayResults`, so a forged verdict can't earn it. *Tide reader* reads Your sense
  of the sea's totals over at least `SEA_STAMP_CALLS` (40) calls and sets your right calls against
  Atlas's on the photos it pinned (`rightWhereAtlas` against `atlasRight`), level not ahead. A
  friend's challenge or a practice game counts toward the calls only. No new storage. Unit tests
  for both stamps, forged counts and the loader; a component test for the group; e2e on desktop
  and phone plays a perfect game from the Stamps link and finds Shoreline earned and the calls
  counted; the Stamps e2e's seeded day now misses one call so it stays short of Shoreline)

## Milestone 39 — How far from the equator?: read the latitude in a photo

A game about the number a photo's light, plants and roofs carry most plainly: its latitude. A low
sun and long shadows, palms or birches, flat roofs or steep ones for snow all say how far from the
equator a place is, north or south alike. The truth is the catalog's own latitude, and Atlas plays
from its pin's, so every call is a small read of where the model puts a photo on the globe's
bands. Still the static site with no accounts.

- [x] Web: How far from the equator?: `/equator` deals six photos, each called as one of four bands
  of latitude (the tropics under 23.4°, the subtropics 23.4° to 35°, the mid-latitudes 35° to 55°,
  the high latitudes over 55°, north or south) by tap or 1 to 4; the answer gives the photo's
  latitude and lights its band with your call and Atlas's pin on it; the end sets you against
  Atlas and keeps the best of six, in the Games menu and the controls sheet
  (`web/src/lib/game/equator.ts`: `equatorMap` keeps each photo's latitude and Atlas's pin's to a
  tenth of a degree and leaves out photos within 1° of a band's edge; `dealEquator` deals each
  photo's band by a fair die over the bands with photos left, since the catalog leans to the
  mid-latitudes. Unit tests for the bands, the edges, the deal's evenness, the reducer and the
  words; a component test plays a whole game; e2e on desktop and phone plays six photos from the
  Games menu and checks a 320 px phone, with the game in the Games menu, help and axe suites)
- [x] Web: today's How far from the equator?: the same six photos for everyone each UTC day, one
  try, each call kept as it is made so a reload picks up at the next photo, a share line of
  squares spoiling no place, on Today from 2026-12-11 (`/equator/daily`;
  `web/src/lib/game/equatorDaily.ts`: `dailyEquatorOrder` is the free game's fair-die deal on a
  seed hashed from the UTC date; a call is kept as the photo, the band and the two latitudes it was
  judged on, judged again by `judgeEquator` rather than read back, and `equatorResume` resumes a
  kept day only while its photos and latitudes are the page's own. Today lists it with a *Beat
  Atlas* stamp when Atlas pinned all six. Unit tests for the deal, storage, resume and share; a
  component test for the day, its resume and a forged day; e2e plays a day through a reload and
  shares it, and checks a 320 px phone)
- [x] Web: challenge a friend to How far from the equator?: the same six photos from a link
  carrying each band called, the friend's band shown after theirs, *Send yours back* and a
  head-to-head picture
  (`web/src/lib/game/equatorChallenge.ts`: the link is the six ids and a digit a band, 1 tropics
  to 4 high latitudes, e.g. `?challenge=<ids>_312441`; `parseEquatorChallenge` takes it only as
  six different own keys of the page's `EquatorMap`, else a fresh game with a notice. The sender's
  score is never carried: `equatorFriendCall` judges each digit against the photo's own latitude,
  and `equatorChallengeScore` counts it over the photos played so far. The answer card marks
  *Friend* on the band row with their tally, the end lists both calls a row, and *Send yours back*
  and the head-to-head picture (`equatorHeadToHead`, band names and ticks only) come from the same
  module; a challenge never sets a best. Unit tests for the link, the judging, the words and the
  picture; component tests for a whole challenge, broken links and the free game's link; e2e on
  desktop and phone sends a game, answers it, sends one back and saves the head to head)
- [x] Web: your sense of latitude on Your map: over every call, how often you put each band right
  beside Atlas on the same photos, and whether your misses lean toward the equator or the poles
  (`web/src/lib/game/latSense.ts`: every call, free, challenge or today's, is kept once as it is
  made, as three band numbers (the photo's, yours, Atlas's pin's or null), newest 400; never a
  photo, a place or a latitude. `LatSense` on Your map sets each band's right calls beside Atlas's
  and says which way the misses lean. Unit tests for the log, the tallies and the words; component
  tests for the section and for keeping each call once; e2e on desktop and phone plays two calls,
  checks the bands and the lean through a reload and the page width; axe on the section)
- [x] Web: How far from the equator? stamps: *Sun reader* for a whole game right, and *Navigator*
  for reading latitude better than Atlas over at least 40 photos, in a group on Stamps with progress
  (`web/src/lib/stamps.ts`: *Sun reader* takes the most right of the free game's best
  (`whereabout:equator-best`, whole games only) or a whole day's game judged again from its kept
  latitudes with `equatorDayResults`, so a forged verdict can't earn it. *Navigator* reads Your
  sense of latitude's totals over at least `EQUATOR_STAMP_CALLS` (40) calls and sets your right
  calls against Atlas's on the photos it pinned, level not ahead. A friend's challenge counts toward
  the calls only. No new storage. Unit tests for both stamps, forged counts and the loader; a
  component test for the group; e2e on desktop and phone plays a perfect game from the Stamps link
  and finds Sun reader earned and the calls counted; the Stamps e2e's seeded day now misses one
  call so it stays short of Sun reader)

## Milestone 40 — Practise the bands, and North or south?

How far from the equator? gets the practice game the sea already has, its answer draws how far
off a call was, and a quick streak game asks the plainest latitude question of all: which side of
the equator. Still the static site with no accounts.

- [x] Web: a practice game of How far from the equator? dealt from the band you miss most, linked
  from Your sense of latitude
  (`latPractice` picks the band you miss most, ties to the worse rate, then toward the equator, and
  the band you most often call it instead, ties to the nearer; `dealLatPractice` deals three from
  each, shuffled together, at `/equator/practice`, offered on Your map only when the deck has three
  in both. A practice game keeps no best and offers no challenge, and says so when there is
  nothing to practise. Unit tests for the pick, the ties and the deal; component tests for the
  link and a whole practice game; e2e on desktop and phone follows the link from Your map and plays
  it; axe on its screen)
- [x] Web: How far from the equator?'s answer draws a pole-to-pole strip with the band edges, the
  photo's latitude and Atlas's pin's on it, so how far off a call was reads at a glance on a phone
  (`latStripPos` and `latStripSegments` place a latitude and cut the strip at every band edge,
  mirrored about the equator; `LatStrip` on the answer card lights the spot's band both sides and
  marks the photo above the line and Atlas's pin below, hidden from screen readers since the card
  says both latitudes. Unit tests for the placing and the cuts; component tests for the lit band,
  the marks and a photo Atlas never pinned; e2e on desktop and phone keeps the mark on screen)
- [x] Web: North or south?'s rules: a fair deal and a run that ends at the first miss
  (`hemisphereMap` leaves out photos within a degree of the equator; `dealHemisphere` flips a fair
  coin for each photo's side, so a player who always says north gains nothing from a catalog that
  leans north, and ends the deck when the coin lands on an empty side; `hemisphereReducer` plays on
  while calls are right, Atlas calls the side its pin is on, and the best run is kept in the
  browser. `bundledHemisphere` is the deck. Unit tests for the deck, the coin's fairness on a
  lopsided deck, the run, Atlas's call and the best)
- [x] Web: North or south?: one photo at a time, call the hemisphere it was taken in, a run ending
  at the first miss with the best streak kept in the browser, Atlas's call from its own pin
  (`NorthOrSouth` at `/north-or-south`: North or South by tap or 1 and 2; the answer gives the
  latitude, the side and Atlas's call from its pin, and a miss ends the run with Start a new run.
  The best is kept after every right call and shows in the Games menu and the controls sheet.
  Component tests for the deal, a run by tap and key, the miss, a new best, a cleared deck and an
  empty one; e2e on desktop and phone plays a run from the Games menu to its first miss and keeps
  the best; axe on its first screen)
- [x] Web: North or south?'s answer draws a pole-to-pole strip with the photo's side lit, the
  photo marked above the equator and Atlas's pin below, so how near the line a call was reads at a
  glance on a phone (`HemiStrip`, hidden from screen readers since the card says both latitudes.
  Component tests for the lit side, the marks, a mark near a pole and a photo Atlas never pinned;
  e2e on desktop and phone keeps the mark inside the card)
- [x] Web: today's North or south?: the same photos for everyone each UTC day, one try, kept
  through a reload, a share line of squares spoiling no place (`/north-or-south/daily`: the free
  runs' fair-coin deal on a seed hashed from the UTC date. Each call is kept as the photo, the side
  and the two latitudes it was judged on, judged again on reload, and a kept day resumes only
  while its photos and latitudes are the page's own and only its last call is a miss
  (`hemiResume`). Unit tests for the deal, the resume, the stored shape and the share; component
  tests for a reload, the miss, a finished day, a forged day and a cleared one; e2e on desktop
  and phone; axe on its first screen)
- [x] Web: today's North or south? on Today, set against Atlas for a Beat Atlas stamp
  (`hemiDayRun` reads a kept day's streak, Atlas's tally and how it ended from its calls, judged
  again; each kept day now also keeps how many photos were dealt, so Today can tell a run that
  called every photo from one still going without the deck. Today lists it from 2026-12-12 as a
  streak game, called against Atlas when it pinned every photo shown, which adds a Beat Atlas
  stamp. Unit tests for the run, the stored deal length and Today's reading of it; Today's and
  Stamps' e2e full days seed it)
- [x] Web: North or south? stamps: Line crosser for 15 sides called right in a row in one run
  (`hemiStamps` reads the longest run, the free runs' best or a kept day's streak, judged again
  from its latitudes; `hemiDayRun` now counts no call kept after the miss that ended a run. The
  group links to both runs. Unit tests for the stamp, its progress and the sources; component test
  for the group, its links and the progress)
- [x] Web: North or south? on Your map: how often you and Atlas call each hemisphere right
  (`web/src/lib/game/hemiSense.ts`: every call, free or today's, is kept once as it is made, as
  three side numbers (the photo's, yours, Atlas's pin's or null), newest 400; never a photo, a place
  or a latitude. `HemiSense` on Your map sets each side's right calls beside Atlas's, says who tells
  the hemispheres apart better on the photos Atlas pinned, and which way the misses lean, reading
  them with latitude's tallies. Unit tests for the log, the sides, the lean and the verdict;
  component tests for an empty log, junk, a full read and a missing side; e2e on desktop and phone
  plays a run and reads it back on Your map, once, after a reload; axe on the section)

## Milestone 41 — North or south?: beat Atlas, and play it with friends

North or south? grows the pieces the other games have: a stamp for out-calling Atlas, a
friend's challenge, a harder deal near the line and a practice for the side you miss. Still the
static site with no accounts.

- [x] Web: North or south? stamp: Pole star for more sides called right than Atlas over at least
  40 photos, set against the ones it pinned (`HEMI_STAMP_CALLS`; `loadHemiSources` reads your
  sense of the hemispheres' totals, so every call counts once, free or today's; level is not
  ahead. The group's intro links to Your map. Unit tests for the wait, the earn, level and behind
  and the sources; component test for the stamp and the link)
- [x] Web: challenge a friend to North or south?: the same deal by link, the sender's run shown
  after theirs, and *Send yours back* (`hemiChallenge.ts`: the link has Further North's shape, the
  photos up to the miss, the seed and the streak; the friend plays on through the rest of the
  seed's deal. Unit tests for the link, the order, the words and the head to head; component and
  e2e tests for sending, answering and a link set aside)
- [x] Web: North or south? near the line: a run dealt only from photos inside the tropics, where
  the sun and the seasons tell least, its best kept apart from the free runs' (`tropicsMap` keeps
  the photos under `LAT_EDGES_DEG[0]` either side; `BEST_HEMI_TROPICS_KEY`. Unit tests for the
  deck and the separate best; component and e2e tests for the deal, the best and the links; axe
  on the page)
- [x] Web: practise the side you miss in North or south?: a short run weighted to the side you
  most often miss, from Your sense of the hemispheres (`hemiPracticeSide` picks the side whose
  photos you miss most; `dealHemiPractice` draws up to 10 photos with a coin that lands on that
  side seven times in ten, so the other side still turns up. `/north-or-south/practice`, linked
  from Your map, never sets a best or sends a challenge. Unit tests for the side, the weighting and
  a short deck; component tests for nothing to practise and a practice run; e2e on desktop and
  phone from Your map's link; axe on the page)
- [x] Web: North or south?'s answer names the clue it can: for a photo Atlas called on the wrong
  side, how far its pin was from the equator, so a near-the-line slip reads differently from a
  wild one (`kmFromEquator` measures along the meridian to the nearest 10 km; a pin under
  `HEMI_SLIP_DEG` (5°) from the line is a slip, any further a wild miss, in the player's units.
  Unit tests for the distance; component tests for both words in km and miles)

## Milestone 42 — East or west?

North or south?'s twin along the other axis: call which side of the prime meridian a photo was
taken on. The Americas against the rest is easy; Spain, Britain, Ghana and Morocco west of
Greenwich while France and Nigeria sit east are what end a run. Still the static site with no
accounts.

- [x] Web: East or west?'s rules: a fair deal and a run that ends at the first miss
  (`web/src/lib/game/eastWest.ts`: `eastWestMap` leaves out photos within a degree of Greenwich
  or the 180th meridian; `dealEastWest` flips the same fair coin as North or south?, now shared as
  `fairCoinDeal`, so a catalog two thirds east pays nothing to a player who always says east;
  `eastWestReducer` plays on while calls are right, Atlas calls the side its pin is on, and the
  best run is kept in the browser. `bundledEastWest` is the deck. Unit tests for the deck, both
  meridians' margins, the coin's fairness on a lopsided deck, the run, Atlas's call and the best)
- [x] Web: East or west?: one photo at a time at `/east-or-west`, West or East by tap or 1 and 2,
  the answer giving the longitude, the side and Atlas's call from its pin, a miss ending the run;
  the best in the Games menu (`EastOrWest`, west on the left as on a map; the best is kept after
  every right call and shows on its Games menu card and in the controls sheet. Component tests for
  the deal, a run by tap and key, the miss, a new best and an empty deck; e2e on desktop and phone
  plays a run from the Games menu to its first miss and keeps the best; axe on its first screen)
- [x] Web: East or west?'s answer draws a strip from the 180th meridian round to the 180th with
  the photo's side of Greenwich lit, the photo marked above and Atlas's pin below, so a near miss
  reads at a glance (`MeridianStrip` on `lngStripPos`, hidden from screen readers since the card
  says both longitudes. Unit tests for the position; component tests for the lit side, the marks,
  a mark near the 180th meridian and a photo Atlas never pinned; e2e on desktop and phone keeps
  the mark inside the card)
- [x] Web: today's East or west?: the same photos for everyone each UTC day, one try, kept through
  a reload, a share line of squares spoiling no place (`/east-or-west/daily`: the free runs'
  fair-coin deal on a seed hashed from the UTC date. Each call is kept as the photo, the side and
  the two longitudes it was judged on, with how many photos the day dealt, judged again on reload,
  and a kept day resumes only while its photos and longitudes are the page's own and only its last
  call is a miss (`ewResume`). Unit tests for the deal, the resume, the stored shape and the share;
  component tests for a reload, the miss, a finished day, a forged day and a cleared one; e2e on
  desktop and phone; axe on its first screen)
- [x] Web: today's East or west? on Today, set against Atlas for a Beat Atlas stamp (`ewDayRun`
  reads a kept day's streak, Atlas's tally and how it ended from its calls, judged again. Today
  lists it from 2026-12-13 as a streak game, called against Atlas when it pinned every photo shown,
  which adds a Beat Atlas stamp. Unit tests for Today's reading of it; Today's and Stamps' e2e full
  days seed it)
- [x] Web: East or west? stamp: Meridian walker for 15 sides called right in a row in one run
  (`eastWestStamps` reads the free runs' best through `loadEastWestSources`; today's runs join it
  when they land. The group links to the game. Unit tests for the stamp, its progress and its
  source; component test for the group, its link and the progress)

## Milestone 43 — East or west?: beat Atlas, and play it with friends

East or west? grows the pieces North or south? has: words for how far Atlas slipped, a harder
deal near Greenwich, your sense of the meridian on Your map, a stamp for out-calling Atlas and a
friend's challenge. Still the static site with no accounts.

- [x] Web: East or west?'s answer tells a slip from a wild miss when Atlas calls the wrong side:
  how far its pin was past the meridian it crossed, Greenwich or the 180th, whichever is nearer
  (`nearestMeridian` measures in degrees of longitude, since the deck keeps no pin latitude to
  turn them into kilometres; under `MERIDIAN_SLIP_DEG` (5°) is a slip. Unit tests for the nearer
  line and its distance; component tests for both words at each line)
- [x] Web: East or west? near Greenwich: a run dealt only from photos within 15° of the prime
  meridian, Western Europe and West Africa, where the side is hardest to tell, its best kept apart
  from the free runs' (`greenwichMap` keeps the photos under `GREENWICH_NEAR_DEG`;
  `BEST_EW_GREENWICH_KEY`; `/east-or-west/near-greenwich`, linked from the free runs. Unit tests
  for the deck, both sides left in the catalog's and the separate best; component and e2e tests
  for the deal, the best and the links; axe on the page)
- [x] Web: your sense of the meridian on Your map: each side called right beside Atlas, from every
  East or west? call, free or today's, and which way your misses lean
  (`web/src/lib/game/meridianSense.ts`: every call, free, near Greenwich or today's, is kept once
  as it is made, as three side numbers (the photo's, yours, Atlas's pin's or null), newest 400;
  never a photo, a place or a longitude. `MeridianSense` on Your map sets each side's right calls
  beside Atlas's, says who tells east from west better on the photos Atlas pinned, and which way
  the misses lean, reading them with latitude's tallies. Unit tests for the log, the sides, the
  lean and the verdict; component tests for an empty log, junk, a full read and a missing side;
  e2e on desktop and phone plays a run and reads it back on Your map, once, after a reload; axe on
  the section)
- [x] Web: East or west? stamp for more sides called right than Atlas over at least 40 photos,
  from your sense of the meridian's totals (Chronometer: `EAST_WEST_STAMP_CALLS`;
  `loadEastWestSources` reads your sense of the meridian's totals, so every call counts once,
  free, near Greenwich or today's; level is not ahead. The group's intro links to Your map. Unit
  tests for the wait, the earn, level and behind and the sources; component test for the stamp
  and the link)
- [x] Web: challenge a friend to East or west?: the same deal by link, the sender's run shown
  after theirs, and *Send yours back* (`web/src/lib/game/ewChallenge.ts`, North or south?'s link
  shape: the photos shown up to the miss, at most `EW_CHALLENGE_PHOTOS`, the seed and the streak;
  a link answers the page it was sent from, so near Greenwich's checks its photos against that
  deck. Unit tests for the link, the order, the words and the head-to-head; component tests for a
  run against a link, broken and gone links, near Greenwich and today's run; e2e on desktop and
  phone sends a run and plays it back)

## Milestone 44 — Practise East or west?, and Four corners

East or west? gets North or south?'s practice for the side you miss, then the two axes meet in a
new game: Four corners, where each photo is called into its quarter of the globe, north-west,
north-east, south-west or south-east of where the equator crosses Greenwich. Still the static
site with no accounts.

- [x] Web: practise the side you miss in East or west?: a short run weighted to the side of
  Greenwich you most often miss, from Your sense of the meridian (`meridianPracticeSide` picks the
  side whose photos you miss most; `dealEwPractice` draws up to 10 photos with a coin that lands on
  that side seven times in ten. `/east-or-west/practice`, linked from Your map, never sets a best
  or sends a challenge. Unit tests for the side, the weighting and a short deck; component tests
  for nothing to practise and a practice run; e2e on desktop and phone from Your map's link; axe
  on the page)
- [x] Web: Four corners' rules: a photo's quarter from its latitude and longitude, a deal that
  draws each photo's quarter with a fair four-sided die so no one corner pays, photos within 1° of
  the equator or a meridian left out, and a run that ends at the first miss (pure reducer and unit
  tests, no page yet)
- [x] Web: Four corners at `/four-corners`, in the Games menu: one photo at a time, four buttons
  laid out as the quarters sit on a map (keys 1 to 4), the answer with the photo's quarter and the
  one Atlas's pin is in, and the best run kept (component and e2e tests on desktop and phone; axe)
- [x] Web: Four corners' answer draws a small world square cut by the equator and Greenwich, the
  photo's quarter lit, the photo and Atlas's pin marked, and says which line Atlas crossed when it
  called the wrong quarter (`worldSquarePos` places a point on the 2:1 world; unit, component and
  e2e tests on desktop and phone)
- [x] Web: today's Four corners: the same photos for everyone each UTC day, one try, kept through
  a reload, with a share line of squares that names no place (`/four-corners/daily` deals the free
  runs' four-sided die on a seed hashed from the UTC date; each call is kept with the places it was
  judged on and judged again on reload, `fcResume` starting the day afresh when a kept place isn't
  the page's own. Unit tests for the deal, the resume, the parse and the share; component tests for
  a reload, a forged day, an ended day and a cleared one; e2e on desktop and phone; axe)
- [x] Web: today's Four corners on Today, set against Atlas for a Beat Atlas stamp (`fcDayRun`
  reads a kept day's streak, Atlas's tally and how it ended from its calls, judged again. Today
  lists it from 2026-12-14 as a streak game, called against Atlas when it pinned every photo shown,
  which adds a Beat Atlas stamp. Unit tests for Today's reading of it; Today's and Stamps' e2e full
  days seed it)

## Milestone 45 — Four corners: beat Atlas, and play it with friends

Four corners grows the pieces East or west? has: a stamp for a long run, words for how far Atlas
slipped, a harder deal near the lines, your sense of the quarters on Your map and a friend's
challenge. Still the static site with no accounts.

- [x] Web: Four corners stamp: Compass rose for 10 quarters called right in a row in one run, free
  or today's (`FOUR_CORNERS_RUN_STAMP`, fewer than East or west?'s 15 as each call is one of four;
  `loadFourCornersSources` takes the free runs' best or the longest of today's runs, judged again
  from the places each keeps. The group links to the game. Unit tests for the stamp, its progress
  and its sources; component test for the group, its link and the progress)
- [x] Web: Four corners' answer tells a slip from a wild miss when Atlas calls the wrong quarter:
  how far its pin was past each line it crossed, in degrees, both when it crossed both
  (`linesPassed` measures latitude past the equator and longitude past the nearer of Greenwich or
  the 180th, as East or west? does; `isCornerSlip` needs every line under `CORNER_SLIP_DEG` (5°).
  Unit tests for the distances and the bar; component tests for a slip at each line, a wild miss
  and a double crossing)
- [x] Web: Four corners near the cross: a run dealt only from photos within 15° of the equator or
  Greenwich, where the quarter is hardest to tell, its best kept apart from the free runs'
  (`crossMap` keeps the photos under `CROSS_NEAR_DEG` of either line, not the 180th;
  `BEST_FC_CROSS_KEY`; `/four-corners/near-the-cross`, linked from the free runs. Unit tests for
  the deck, all four quarters left in the catalog's and the separate best; component and e2e tests
  for the deal, the best and the links; axe on the page)
- [x] Web: your sense of the quarters on Your map: each quarter called right beside Atlas, from
  every Four corners call, free or today's, and which line your misses cross most
  (`web/src/lib/game/quarterSense.ts`: every call, free, near the cross or today's, is kept once as
  it is made, as three quarter numbers (the photo's, yours, Atlas's pin's or null), newest 400;
  never a photo, a place or a coordinate. `QuarterSense` on Your map sets each quarter's right
  calls beside Atlas's, says who reads the quarters better on the photos Atlas pinned, and counts
  the misses that crossed the equator and the meridian. Unit tests for the log, the quarters, the
  lines crossed and the verdict; component tests for an empty log, junk, a full read and a missing
  quarter; e2e on desktop and phone plays a run and reads it back on Your map, once, after a
  reload; axe on the section)
- [x] Web: challenge a friend to Four corners: the same deal by link, the sender's run shown after
  theirs, and *Send yours back* (`web/src/lib/game/fcChallenge.ts`, East or west?'s link shape:
  the photos shown up to the miss, at most `FC_CHALLENGE_PHOTOS`, the seed and the streak; the
  miss says only that it was wrong, since the link doesn't carry which of three quarters was
  called. A link answers the page it was sent from, so near the cross's checks its photos against
  that deck. Unit tests for the link, the order, the words and the head-to-head; component tests
  for a run against a link, broken and gone links, near the cross and today's run; e2e on desktop
  and phone sends a run and plays it back)

## Milestone 46 — Four corners: practise, and read the misses

Four corners gets the beat-Atlas stamp and the practice run its two halves already have, and its
answer and Your map get sharper about which line a call went wrong on. Still the static site with
no accounts.

- [x] Web: Four corners stamp: Astrolabe for more quarters called right than Atlas over at least 40
  photos, from your sense of the quarters' totals (`FOUR_CORNERS_STAMP_CALLS`;
  `loadFourCornersSources` reads your sense of the quarters' totals, so every call counts once,
  free, near the cross or today's; a friend's challenge too; level is not ahead. The group's intro
  links to Your map. Unit tests for the wait, the earn, level and behind and the sources; component
  test for the stamp and the link)
- [x] Web: practise the quarter you miss in Four corners: a short run weighted to the quarter your
  calls miss most, from your sense of the quarters, linked from Your map (`/four-corners/practice`:
  up to `FC_PRACTICE_PHOTOS` photos, half from that quarter and a sixth from each other; never a
  best or a challenge. Unit, component and e2e tests on desktop and phone; axe on the page)
- [x] Web: Four corners' answer on a miss names the line you crossed: the equator, Greenwich or
  both, and how far the photo sat from it, so a near-the-line miss reads differently from a wild one
  (`linesMissed`: the 180th when it is the nearer meridian; a slip when within `CORNER_SLIP_DEG` of
  every line crossed, as Atlas's line reads. Unit and component tests)
- [x] Web: Four corners' end of run sums it up: the quarters you called right as a small 2×2 tally
  beside Atlas's on the same photos (`cornerTally` files each call under the photo's own quarter,
  Atlas counted only on the photos it pinned; `CornersTally` on the card once the run ends, a dash
  for a quarter with no photos. Unit tests for the tally; component tests for the cells and the
  card; e2e on desktop and phone checks the sums, the map layout and the card's fit)
- [x] Web: Four corners stamp: Four winds for one run that calls every quarter of the globe right
  at least twice, so a run dealt mostly from one quarter doesn't earn it (`cornerSpread`: the
  fewest right calls any one quarter got; free and near-the-cross runs keep their best under
  `FC_SPREAD_KEY` after every right call, today's runs are judged again from the days kept, and a
  practice run or a friend's challenge never counts; `FOUR_CORNERS_SPREAD_STAMP`. Unit tests for
  the spread, the stamp and its sources; component tests for a free run, today's and a challenge)

## Milestone 47 — The compass games, side by side

North or south? and East or west? get the sharper answers and end-of-run tallies Four corners
grew, and Your map sets the three compass games against each other. Still the static site with no
accounts.

- [x] Web: East or west?'s answer on your miss names the meridian you crossed, Greenwich or the
  180th, and how far over it the photo sat, a slip or a wild miss as Atlas's line reads
  (`eastWestMissLine`: the side turns round past the 180th, so 178° E is west of it; a slip within
  `MERIDIAN_SLIP_DEG`. Unit and component tests; e2e on desktop and phone reads it on the miss and
  fits the card)
- [x] Web: North or south?'s answer on your miss says how far the photo sat from the equator, a
  slip or a wild miss (`hemisphereMissLine`: the distance in the player's units, a slip within
  `HEMI_SLIP_DEG` as Atlas's line reads. Unit and component tests; e2e on desktop and phone reads
  it on the miss and fits the card)
- [x] Web: East or west?'s end of run tallies west and east beside Atlas on the same photos, as
  Four corners' 2×2 does (`meridianTally` files each call under the photo's own side, Atlas
  counted only on the photos it pinned; `MeridianTally` on the card once the run ends, west left
  of east. Unit tests for the tally; component tests for the cells and the card; e2e on desktop
  and phone checks the sums, the layout and the card's fit)
- [x] Web: North or south?'s end of run tallies north and south beside Atlas on the same photos
  (`hemisphereTally` files each call under the photo's own side, Atlas counted only on the photos
  it pinned; `HemiTally` on the card once the run ends, north above south as on a map. Unit tests
  for the tally; component tests for the rows and the card; e2e on desktop and phone checks the
  sums, the layout and the card's fit)
- [x] Web: Your map sets the three compass games side by side: your share of right calls in North
  or south?, East or west? and Four corners beside Atlas's, from the senses already kept, and the
  game you stand best and worst in by your edge over Atlas on the photos it pinned, since a guess
  is right half the time in two of them and a quarter in the third (`compassRows`, `compassEdge`,
  `compassLine`; `CompassSense` once two games have calls, each name jumping to its own section.
  Unit and component tests; e2e on desktop and phone checks the counts and the fit; axe on the
  section)

## Milestone 48 — The compass games as one

The three compass games read as a set: Your map points you at the one where Atlas beats you most,
a stamp rewards beating it in all three, and Today and the Games menu gather them. Still the
static site with no accounts.

- [x] Web: the compass games side by side offer a practice run of the game where Atlas beats you
  most, straight to that game's practice page (`compassWeakest`: the lowest edge, only while it is
  below level; unit, component and e2e tests)
- [x] Web: compass stamp: Boxing the compass for an edge over Atlas in all three compass games,
  each over at least the calls its own Atlas stamp asks for (unit tests for the stamp and its
  progress; component test on the stamps page; `compassStamps` under its own group, the note
  naming the games still to edge)
- [x] Web: Today gathers the three compass dailies in one row, each done or still to play, and a
  run of all three shares as one line (`compassDay`, `compassDayShare`: streaks and who took the
  set only; `CompassDayCard` above the day's list. Unit and component tests; e2e on desktop and
  phone checks the row down to 320px and the copied text)
- [x] Web: the Games menu sets North or south?, East or west? and Four corners under one Compass
  heading, on desktop and phone (component and e2e tests; axe on the open menu; `COMPASS_MODES`
  in `QuickGames`, so the home page's quick games group them too)
- [x] Web: the compass games side by side share as one line of shares and edges, never a place or
  a photo (`compassShare`, its address Four corners, so a friend lands on a game and not on an
  empty map; unit and component tests; e2e checks the copied text and opens its address)

## Milestone 49 — The compass, played through

The day's three compass games play as one sitting: each run that ends leads on to the next, the
last one tells who took the set, and the set's past days can be read back. Still the static site
with no accounts.

- [x] Web: a compass daily that ends leads straight on to the next of the three still to finish
  (`compassNext`: the set's order, round to the start again, "Carry on" for a run left part way;
  `CompassNext` beside the share on the answer card and the day's result. Unit and component
  tests; e2e on desktop and phone plays all three through and checks the card's fit)
- [x] Web: the last compass daily to end says who took the set and leads to Today, where the three
  share as one (`CompassNext` once `compassDone`, by `compassDayWords` as Today's card tells it, on
  the answer card and each game's result for the day. Component tests; e2e on desktop and phone
  checks the card's fit, the result at 320px and that Today tells the same set)
- [x] Web: the globe games' answer cards (Bullseye, Survival, Country Streak and the rest) checked on
  a phone held sideways, scrolling where they outgrow it as the photo games' now do (a challenge's
  last card lost its verdict off the top; e2e in `e2e/sideways.spec.ts`)
- [x] Web: a phone held sideways sets the globe beside the photo in the main game and every globe
  game, each the screen's full height, where stacked they left the globe under 100px (e2e at
  740×360 and 568×320)
- [x] Web: on a phone held sideways the answer card keeps to the left and the globe frames the pins
  in the space beside it, where the card covered them (`cardInset` in `Globe`, `revealPadding`; unit
  tests; e2e at 568, 740 and 844px wide, with and without reduced motion)
- [x] Web: Today's compass card names the game to play first or carry on with, as one button above
  the tiles (`compassStart`: a run left part way first, then the set's order; unit, component and
  e2e tests)
- [x] Web: how the compass set went on each of the last seven days, on Today, from the days each
  game already keeps (`compassWeek`, from the calendar's tallies: who took the set, or how much of
  it was finished; shown once an earlier day has a run in it. Unit and component tests; e2e down to
  320px)
- [x] Web: a run of days with all three compass games finished, counted on Today's compass card
  (`compassRun`, by the same rule as full days, `dayRun`: today's still to play doesn't break it.
  Unit and component tests; e2e runs axe over the filled-in card in both themes)
- [x] Web: the compass share tells that run of days too, once today makes it two or more
  (`compassDayShare`, as the whole day's share tells full days; unit and component tests)
- [x] Web: a stamp for a whole week of the compass, all three games finished seven days in a row,
  with how far the run has got (Seven bearings, `compass-week`, on the Stamps page by the rule
  Today's card counts by; unit tests; e2e from kept days, down to 320px)
- [x] Web: the last compass daily's answer card says how many days in a row the three make, where
  the run is extended, not only on Today (`CompassNext`, by Today's own `compassRun`, read only once
  the set has ended. Component tests; e2e on desktop and phone checks the card's fit, the result at
  320px and that Today tells the same run)
- [x] Web: Your map's three compass games side by side say how many days' sets you took from Atlas
  over the days kept (`compassTakenWords`, by the same call as Today's last seven days. Unit and
  component tests; e2e on desktop and phone, down to 320px)
- [x] Web: a missed compass day on Today's last seven days says what it broke, the run that ended
  there (`compassBrokeWords`, counted over every day kept, so a run older than the week is told
  whole; today's still to play has ended nothing. Unit and component tests; e2e down to 320px)
- [x] Web: an address with no page, from a mistyped or cut-off link, says so in the game's own look
  and leads on to a game, Today, Your map and Atlas, where it was the framework's bare 404
  (`not-found.tsx`; e2e with axe in both themes, down to 320px)

## Milestone 50 — Nothing in the way

The places a player gets stuck: a photo that doesn't arrive, a button over another button, a page
with no way on. Each found by playing on a phone and a desktop. Still the static site with no
accounts.

- [x] Web: a photo that didn't load can be tried again without losing the round, and comes back by
  itself with the connection (`PhotoViewer`, so in every game that shows one photo large; the
  notice was hidden under the welcome card and the header on a phone. Component tests; e2e from
  320px to 1280px, upright and sideways)
- [x] Web: on a wide screen Full photo no longer sits over the guess button (e2e at five sizes)
- [x] Web: the Games menu on Your map, Your album, World Tour, Test Atlas, How Atlas guesses and
  Pass and play's first screen, which led only back to the main game (component tests; e2e down to
  320px)
- [x] Web: the reveal's camera keeps the place and every pin in the frame. With two guesses that
  missed on opposite sides it centred on the longer arc, leaving the other pin under the card or
  round the back of the globe, and it ran arcs near the poles off the screen (`revealCamera`,
  `enclosingCircle`; tests over Atlas's real guess on every photo)
- [x] Web: the summary's last view of the whole game centres on the circle holding all its places,
  so a round is no longer round the back of the globe, or off its edge, in a game one side of the
  planet can show (`gameCamera`)
- [x] Web: the globe's recentre button no longer sits under Bigger globe (on 320px and 360px phones
  and sideways), and Bullseye's short globe no longer cuts off its zoom buttons (e2e over every
  globe game at four sizes)
- [x] Web: the globe's map credits start folded behind their ⓘ while guessing, where the open box
  covered the top half of a phone's globe, and the ⓘ stays clear of the globe's buttons
- [x] Web: the first visit's welcome no longer sits under the header's buttons on a phone, nor
  behind the globe on a small wide screen (e2e at eleven sizes)
- [x] Web: Bullseye's ring sizes in kilometres keep to one line on a 320px phone, where "2,000 km"
  wrapped and took a line off the globe
- [x] Web: the games with photos side by side (Further North, Fooled Atlas, How far apart?, Which
  way?, Same country?, Odd one out and Line them up) say when a photo didn't load and can try it
  again in its own frame, where they showed the browser's broken image (`GamePhoto`; component tests;
  e2e from 320px, upright and sideways)
- [x] Web: the same for the games that show one framed photo (North or south, East or west, Four
  corners, the coast and equator bands, the clue games, Left or right?, Trust Atlas? and Hedge your
  bets; e2e from 320px, upright and sideways)
- [x] Web: the same where the photo is cropped (Close-up, Spot the clue, where it can still be tried
  again under Atlas's map; `RetryImage`)
- [x] Web: the same where the photo is itself the button (Next door, Match them up, Find the country),
  which can still be tapped without its photo (component tests; e2e from 320px, upright and sideways)
- [x] Web: Today's long list can be narrowed to the games still to play, remembered in this browser
  (`lib/game/todayFilter.ts`; unit and component tests; e2e to 320px)
- [x] Web: on a large phone held sideways (844×390) the globe no longer runs under the score, nor
  off the top of the screen in Bullseye (e2e over every globe game at three sizes)
- [x] Web: on a phone held sideways the games that show photos over their controls lay them side by
  side, with How far apart?'s slider and Which way?'s compass beside them. Stacked, their photos were
  15 to 25px tall (the `sideways:` variant; e2e over six games at three sizes)
- [x] Web: Hedge your bets on a phone held sideways sets its four countries beside the photo, which
  they had squeezed out altogether, and its answer card keeps Next photo in sight (e2e at three sizes)
- [x] Web: Spot the clue on a phone held sideways sets its controls and answer beside the photo, whose
  squares were 10px wide under them (e2e at three sizes)
- [x] Web: Push your luck and Photo by photo on a phone held sideways show their photo at full
  height beside the names; under them it had no height at all (`wb-aside`; e2e at three sizes)
- [x] Web: Name the country and Close-up on a phone held sideways do the same, whose photo was a 52px
  strip over the names (e2e at three sizes)
- [x] Web: How far from the equator?, How far to the sea?, What's on the ground? and Which climate? on
  a phone held sideways set their buttons, then the answer, beside a full-height photo; the answer's
  card had covered it (`wb-aside-card`; e2e at three sizes)
- [x] Web: Trust Atlas? on a phone held sideways does the same, with Atlas's answer over the two calls
  (e2e at three sizes)
- [x] Web: the compass games (North or south?, East or west?, Four corners) on a phone held sideways
  do the same. Their runs end on a card with two or three ways on: the first stays in sight, the
  rest follow it in the scroll (`wb-aside-more`; e2e at three sizes)
- [x] Web: Left or right? on a phone held sideways does the same, and its tilted photo can be swiped
  across the buttons without scrolling them (e2e at three sizes)
- [x] Web: Clue mix on a phone held sideways does the same, with three answers to a row so that all
  seven continents are in sight on a 568×320 phone (`wb-aside-three`; e2e at three sizes)
- [x] Web: Find the country and Next door on a phone held sideways set their question, then the
  answer, beside four photos two by two, which were strips 80px tall that the answer's card then
  covered (`wb-aside-four`; e2e at three sizes)
- [x] Web: Odd one out on a phone held sideways does the same, its run's end keeping a way on in sight
  (e2e at three sizes)
- [x] Web: Match them up on a phone held sideways shows its photos and place names without a scroll
  between them, Lock in beside the fifth photo, and its verdict beside the answers (`wb-match`; e2e
  at three sizes)
- [x] Web: a day is written in words ("December 17") on Today, in the daily games' headers and on
  their results, where it was a raw `2026-12-17`; shared text keeps the sortable date
  (`lib/dayWords.ts`; unit tests in three time zones)
- [x] Web: Trust Atlas? and Hedge your bets share the other quick games' header on an upright phone:
  the score sat in mid-screen on a line of its own, taking up to 80px off the photo (e2e at 320px and
  360px)
- [x] Web: Stamps, 25 phone screens long with over a hundred stamps, can be narrowed to the ones
  collected or still to collect, as Today's list can (`ListSwitch`; component tests; e2e to 320px)
- [x] Web: How Atlas guesses opens with a list of its sections, each a tap away on its long page
  (component test; e2e to 320px)
- [x] Web: the page at a wrong address has the Games button, like every other page (component test;
  e2e to 320px)
- [x] Web: Stamps names the three stamps closest to being collected, not only the next one, each a tap
  from its card on the long page (`nextStamps`; unit and component tests; e2e to 320px)
- [x] Web: a continent's blank card in the album keeps its arrow on the line with its words: on a
  320px phone "Find them in North America" and "…South America" wrapped and left "→" alone on a last
  line (no-break space; component test; e2e at 320px)
- [x] Web: a closest call's "Play North America →" on Your map keeps its arrow on the line with its
  words on a 360px or 375px phone, where it fell alone onto a last line (component test)
- [x] Web: How far apart?'s slider is a 32px-tall target, the track centred in it: at Chrome's
  default 16px a phone tap a few pixels off the track missed. Its margins shrink by as much, so the
  bar takes no more room (e2e: a tap 12px below the track sets the estimate)
- [x] Web: every game's free/today switch in its header ("Today's game", "Free runs", "Near
  Greenwich"…) takes a tap up to 12px from its words: the one-line links were 18-20px tall and a
  thumb missed them. A centred 24px tap area (`tap-24`) adds no height to the header (e2e over all
  29 games and their dailies on a phone)
- [x] Web: Pass and play tells two players apart when they give the same name (or one types
  "Player 2" and the next leaves theirs empty): the later one becomes "Ana 2", where both read
  "Pass to Ana" and the final table could crown "Ana" without saying which (`cleanNames`; unit
  tests)

## Milestone 51 — What next?

Today lists over twenty games, and a player who has played a few should never have to wonder
which to open next. Still the static site with no accounts.

- [x] Web: Today's "Pick one for me" opens a game still to play today, one not started yet before
  a run under way, chosen once per visit (`pickForMe`; unit and component tests; e2e to 320px)
- [x] Web: a daily game's result screen leads on to a game still to play today, as the compass
  dailies already do for each other: "Next: Daily Five" beside the share, the same pick as Today's,
  never the game just ended (`DayNext` in `DailyRunResult`; component tests; e2e on a phone)
- [x] Web: a streak daily's screen at the miss that ends the run leads on the same way, without a
  reload to its result screen first (`ShareDay` given the run's day; component test; e2e on a phone)
- [x] Web: the Games menu's Today card offers the same pick, so it is one tap from any screen
  (`TodayLink`; component test; e2e at 320px)
- [x] Web: once every game is played, Today offers a free run of a quick game picked for the player
  in place of "Pick one for me": one of the eight run-until-the-first-miss games, its free play
  (`pickFreeRun`; unit and component tests; e2e to 320px)
- [x] Web: Today names the game it picked and can roll again without leaving the page, never
  naming the same game twice in a row ("Picked for you: Play: …" and "Pick another", the free
  run too; `rollAgain`; unit and component tests; e2e to 320px)

## Milestone 52 — Today at a glance

Today is the page a returning player opens first, and with over twenty games it should say at a
glance how far through the day they are and what comes next. Still the static site with no
accounts.

- [x] Web: a bar under Today's "N of M played" fills with the games finished, gold once all are
  played, so the day's progress shows without reading the count (a labelled meter; component test;
  e2e on a phone)
- [x] Web: Today's browser tab says how far through the day the player is ("Today · 7 of 23 played"),
  so a pinned or background tab tells it without opening (component test; e2e)
- [x] Web: "Still to play" lists the games under way before the ones not started, so a run left
  half-played is the first thing on the list (`gamesLeft`; unit test; e2e on a phone)
- [x] Web: the time to the next deal also names it in the player's own clock ("in 2h 12m, at 7:00
  PM"), since midnight UTC means little to most players (unit and component tests)
- [x] Web: finishing the last of the day's games is marked on Today the next time it opens: a "Full
  day" note with the run of full days, shown once for the day (component test; e2e on a phone)

## Milestone 53 — Full days worth chasing

A run of full days is the thing a returning player keeps, so Today should make it worth keeping:
what the best run was, what yesterday came to, and a quick way back to a day's missed games. Still
the static site with no accounts.

- [x] Web: Today's "Full days" names the best run kept while the run now is shorter ("Best run: 6
  full days."), so a broken run leaves something to win back (`bestFullDays`; unit and component
  tests)
- [x] Web: Today says how yesterday went under "Full days" ("Yesterday: 12 of 23 played", or a full
  day), so a player opening a new day sees what they left (`yesterdayWords`; unit and component
  tests)
- [x] Web: the "Full day" note carries its own "Share your day" button, so the moment the day is
  made full is the moment to share it (the day's one share moves into the note while it shows;
  component test; e2e on a phone)
- [x] Web: the Games menu's Today card is marked gold once the day is full, as Today's own bar is
  (component test; e2e)
- [x] Web: a past day on the calendar tells its count on a tap as well as a hover, so a phone player
  can read it (each day is a button with its words as a hover title; a tap says "November 2: 2 of 7
  finished" in a line under the calendar and a second tap puts it away; the button is named by
  screen-reader-only words, not an aria-label, so axe's name-matches-text rule holds; component
  test; e2e on a 320px phone)

## Milestone 54 — A day on the calendar, opened

Today's calendar now answers a tap, so each day can open onto what it came to: which games were
played, how it went against Atlas, and a way around the calendar by keyboard. Still the static site
with no accounts.

- [x] Web: a tapped part-played day names the games it came to, or the ones it missed once most were
  played ("Played: Further North and Odd one out.", "Missed: Which way?."), counting only the games
  dealt that day (`dayPlayedWords`; unit and component tests; e2e)
- [x] Web: a tapped day says how it went against Atlas, from the games finished that day that can
  be called ("You beat Atlas at 3 of 5.", with ", level at 1" when any were level; `dayVersusWords`;
  unit and component tests)
- [x] Web: the arrow keys move between days on the calendar and say each one, as a tap does, so the
  calendar reads without a pointer (left and right a day, up and down a week; component test; e2e)
- [x] Web: the best run of full days is marked on the calendar with a gold line under its days, so
  the run to win back shows where it was, while the run now is shorter; a tap on one of its days
  adds "in your best run" (`bestFullDayDates`; unit and component tests; e2e on a 320px phone)
- [x] Web: Escape, or a tap outside the calendar, puts a tapped day's words away (a tap on the
  words themselves leaves them; component test)

## Milestone 55 — A missed day, made up

The calendar shows what each day came to; now it leads back into the days it shows, so a missed
day is something to play rather than only a gap. Still the static site with no accounts.

- [x] Web: a tapped past day whose Daily Five wasn't played offers "Play November 2's Daily Five",
  opening that day from the archive (not today's, and not one already played from the archive;
  component test; e2e on a 320px phone)
- [x] Web: a tapped day whose Daily Five was played later from the archive says its score
  ("Daily Five, played later: 18,240"; component test)
- [x] Web: Home and End on the calendar jump to the first day shown and to today, saying the day as
  the arrow keys do (component test)
- [x] Web: an archived Daily Five's results screen leads back to Today's calendar ("Back to
  December 24 on Today's calendar", opening `/today?day=…` with that day already tapped and in
  view; component tests; e2e on a 320px phone)
- [x] Web: on a phone, a tapped day's words and its button scroll into view when they fall below the
  screen, only as far as needed (e2e on a 320px phone)

## Milestone 56 — Today on the calendar, and the month so far

The calendar reads back over past days; now it speaks to the day still under way and to the month
as a whole, and a day there can be passed on. Still the static site with no accounts.

- [x] Web: a tapped today names its unplayed games as "Still to play", not "Missed", since they can
  still be played until midnight UTC (`dayPlayedWords` on today; unit and component tests)
- [x] Web: a tapped today offers a button to the first game still to play ("Play Hot and cold"), so
  the calendar leads on into the day (component test; e2e on a 320px phone)
- [x] Web: a line under the calendar counts the month so far ("December so far: 3 full days, 61
  games finished"; `monthWords`; unit and component tests)
- [x] Web: days on the calendar where you beat Atlas at more games than it beat you carry a small
  dot, and their words add "you took the day from Atlas" (`dayAtlasCall`; unit and component
  tests; e2e on a 320px phone)
- [x] Web: a tapped past day can be shared on its own ("Share November 2"), with the same
  counts-only lines Today shares for that day (component test)

## Milestone 57 — The month against Atlas

The calendar counts the month so far; now it tells the month as a contest with Atlas and as a
month among others, so a player has a reason to keep the month going. Still the static site with
no accounts.

- [x] Web: under the month's count, a line says how the month's days went against Atlas ("Against
  Atlas: you took 4 days, Atlas took 2, 1 level."), over the days that can be called
  (`monthAtlasWords`; unit and component tests)
- [x] Web: a key under the calendar explains its marks, shown only while one is on it ("● a day you
  took from Atlas", "— your best run of full days"), so a player can read the dot and the gold line
  without tapping (component test; e2e at 320px)
- [x] Web: in a month's first week, a line says how last month ended over the days still kept
  ("November: 9 full days, 214 games finished."; `lastMonthWords`; unit and component tests)
- [x] Web: the month's line names its best day against Atlas, and a tap on it opens that day on the
  calendar (`monthBestAtlasDay`; unit and component tests)
- [x] Web: a tapped past day that was full and taken from Atlas says it in one gold line ("A full day,
  and taken from Atlas."), the best a day can go (component test)

## Milestone 58 — Winning the month

The month now reads as a contest with Atlas; next it says who is ahead, carries last month's
result into the new one, and gives the month's last day its stakes. Still the static site with
no accounts.

- [x] Web: the month's line against Atlas says who leads ("You lead by 2.", "Atlas leads by 1.",
  "Level so far."), by days taken (`monthAtlasLead`; unit and component tests)
- [x] Web: in a month's first week, last month's line says how its days went against Atlas too
  ("November: 9 full days, 214 games finished. You took 6 days from Atlas, Atlas took 3.";
  `lastMonthAtlasWords`; unit and component tests)
- [x] Web: on a month's last day, a line says what today decides ("Last day of December: take it
  and the month is yours.", or that Atlas has the month whatever happens; `monthLastDayWords`;
  unit and component tests)
- [x] Web: today's share line carries who leads the month against Atlas, once a day can be called
  (`todayShare`; unit test that no place names or photos leak)
- [x] Web: the month's line names its fullest day ("Most games in a day: 7, on December 3."), and a
  tap opens that day on the calendar (unit and component tests; e2e at 320px)

## Milestone 59 — Runs against Atlas

The month reads as a contest; now the days in a row matter too, for you and for Atlas, so a run
is something to keep or to break. Still the static site with no accounts.

- [x] Web: a line under the month says how many days in a row you took from Atlas, once two
  ("3 days in a row taken from Atlas."), asking for today while it isn't taken yet ("Take today
  to make it 4."; `atlasDayRun`, `atlasRunWords`; unit and component tests)
- [x] Web: when Atlas took the last two days or more and today isn't yours yet, the line says so
  instead ("Atlas has taken 2 days in a row. Take today back."; `atlasRunAgainstWords`; unit and
  component tests)
- [x] Web: today's share line carries a run of days taken from Atlas once it reaches two, today's
  included (`todayShare`; unit test that no place names or photos leak)
- [x] Web: the month's longest run of days taken from Atlas, when longer than the one now, is
  named with its first day, and a tap opens that day on the calendar (unit and component tests)
- [x] Web: the run lines fit a 320px phone beside the month's lines, with nothing cut off (e2e at
  320px)

## Milestone 60 — Games against Atlas

The days and runs read as a contest with Atlas; next the calendar says which games it is won
and lost on, so a player knows where they beat the model and where to win days back. Still the
static site with no accounts.

- [x] Web: a tapped day names the games it was won on against Atlas ("Beat Atlas at: Further
  North · Which way?", three named and the rest counted; `dayWinsWords`; unit and component tests)
- [x] Web: a tapped day names the games Atlas beat you at too ("Atlas beat you at: Odd one out";
  `dayLossesWords`; unit and component tests)
- [x] Web: a line under the month names the game you beat Atlas at most this month ("Your best
  game against Atlas: Further North, 5 wins."), a tap opening that game (unit and component tests)
- [x] Web: and the game Atlas beats you at most this month, a tap opening it to win back ("Atlas's
  best game against you: Which way?, 3 wins."; unit and component tests)
- [x] Web: the game lines fit a 320px phone beside the month's and run lines, with nothing cut off
  (e2e at 320px)

## Milestone 61 — A new month against Atlas

The month's lines say which games Atlas is won and lost on; when the month turns, those results
should not vanish overnight, and each game should show its own score against Atlas. Still the
static site with no accounts.

- [x] Web: in a new month's first week, a line names the game you beat Atlas at most last month
  ("Your best game against Atlas in December: Further North, 5 wins."), a tap opening it
  (`lastMonthBestGame`; unit and component tests)
- [x] Web: and the game Atlas beat you at most last month, a tap opening it to win back ("Atlas's
  best game against you in December: Which way?, 3 wins."; `lastMonthWorstGame`; unit and
  component tests)
- [x] Web: each game against Atlas on Today shows its month's score ("This month: you 4, Atlas 2"),
  once a day of it can be called (`monthGameScores`; unit and component tests)
- [x] Web: today's share line names the month's best game against Atlas, scores only (unit test
  that no place names or photos leak)
- [x] Web: last month's game lines and the per-game scores fit a 320px phone, with nothing cut off
  (e2e at 320px)

## Milestone 62 — Months kept

Every daily game forgets a day after 30, so by a new month's first week the start of last month
is already gone, and nothing at all is left of the months before it. Today now keeps a small
ledger of each day's count and its calls against Atlas, so past months and the year can be told
whole. Still the static site with no accounts.

- [x] Web: Today keeps each day's count and calls against Atlas after the games forget the day (a
  day ledger in localStorage, merged on every visit, a little over a year at most; `keepDays`),
  so last month's lines in a new month's first week count all of last month, not only its last 30
  days (unit and component tests)
- [x] Web: in a new year's first week, Today says how last year went against Atlas from the ledger
  ("2026: you took 40 days from Atlas, Atlas took 31.", with its full days and games finished;
  `lastYearWords`; unit and component tests)
- [x] Web: the You page lists the months kept against Atlas, newest first ("December 2026: you
  took 12 days, Atlas took 9."; the year named so two Decembers never read the same), a month you
  won marked in gold (`atlasMonths`, from the day ledger; unit and component tests)
- [x] Web: the You page names your best month against Atlas, by the widest margin of days taken,
  the newer month on a tie ("Your best month against Atlas: December 2026, 12 days to 9.";
  `bestAtlasMonth`; unit and component tests)
- [ ] Web: last year's line and the month list fit a 320px phone, with nothing cut off (e2e at
  320px)

## Beyond

Rooms, distillation, deployment and a research write-up (`docs/architecture.md`). New
daily-sized steps get added here as each milestone starts.

## Waiting on you

(The daily job lists blocked steps here with what it needs.)

- **Look at two catalog photos by eye.** They set the scene gate's bars (`data/scene_gate/report.md`,
  "closest to each threshold"): `wm077` (St Olof's church ruin, Sigtuna) is the only keeper near the
  indoor bar, and `wm126` (El Gouna, Egypt) is the top keeper for people, not-a-photo and second for
  text. If either is really a reject, drop it from `data/curation/photos.csv` and the gate tightens
  on its own when CI recalibrates. (The daily job cannot open Commons images from its sandbox.)

- **Short site address on Vercel.** Sign in at vercel.com with GitHub, *Add New → Project*,
  import `sugianand/whereabout`, set **Root Directory** to `web` and leave the rest as detected
  (the static export needs no base path there). Name the project `whereabout`, or add a free
  `*.vercel.app` name under *Settings → Domains* if that one is taken, then share
  the address so the README can link to it. GitHub Pages stays on as a mirror.
