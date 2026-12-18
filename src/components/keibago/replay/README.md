# KeibaGo replay engine

The 3D race on the KeibaGo.ai pages is drawn by KeibaGo's own replay engine: the code its
product draws every race with. These files are copied from the product repo (`gptsport`,
`components/replay/` and a few modules of `lib/`), so the portfolio shows the real thing.
`../RaceScene.tsx` only directs it: where the field is, and where the camera stands.

| Files                                                   | What they are                                                |
| ------------------------------------------------------- | ------------------------------------------------------------ |
| `horseModel.ts`, `horseBody.ts`, `horseCoat.ts`         | The horse: one skinned body, its coat, the gallop            |
| `jockeyBody.ts`, `jockeyKit.ts`, `sdfMesh.ts`           | The jockey, the silks, and the mesh builder both share       |
| `track.ts`, `venueCourses.ts`                           | A course on its real rails, with its slopes                  |
| `venueScene.ts`, `venueScenery.ts`, `venueLandmarks.ts` | The venue: ground, stands, buildings, the big screen         |
| `finishDressing.ts`, `trees.ts`, `groundShading.ts`     | The winning post and boards, trees, the photographed ground  |
| `atmosphere.ts`, `postFx.ts`, `surfaceEffects.ts`       | Light and sky, the effects pass, kickback and grass          |
| `lib/`                                                  | Course profiles, elevation, the sun's position, shared types |

Data: `lib/courses/*.json` holds Tokyo only (the product carries every venue), and the venue's
scenery and aerial photograph are in `public/venue-scenery/` (credits in
`public/scene/CREDITS.md`).

Changes made on the way in, to reapply after copying the files again:

- Imports that pointed at the product's own modules (`@/lib/…`, `@/schema/RaceScenario`) now
  resolve inside this folder; the shared types live in `lib/types.ts`.
- Jump races are left out: `venueCourses.ts` never loads a jump route.
- `lib/replayAtmosphere.ts` carries Tokyo's coordinates only.
- A few annotations for this repo's strict TypeScript, and one unused variable removed.
