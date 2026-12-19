# KeibaGo replay models

The 3D race on the KeibaGo.ai pages uses KeibaGo's own horses, jockeys and course data: the
ones its product draws every race with. These files are copied from the product repo
(`gptsport`, `components/replay/` and a few modules of `lib/`). `../RaceScene.tsx` builds the
rest of the scene (a dark studio, one lamp, Tokyo's dirt course after rain) and directs it.

Only the core is carried here. The product's venue (stands, city, aerial photograph, weather,
grass and kickback effects) was tried and taken out: it drew about 1.9 million triangles a
frame, which a phone will not hold alongside the rest of the site.

| Files                                           | What they are                                                |
| ----------------------------------------------- | ------------------------------------------------------------ |
| `horseModel.ts`, `horseBody.ts`, `horseCoat.ts` | The horse: one skinned body, its coat, the gallop            |
| `jockeyBody.ts`, `jockeyKit.ts`, `sdfMesh.ts`   | The jockey, the silks, and the mesh builder both share       |
| `surfaceDetail.ts`, `brackets.ts`               | Fine detail for coat and cloth; cap colours by bracket       |
| `track.ts`                                      | A course on its real rail line: positions, ribbons and rails |
| `lib/`                                          | Course profiles and outlines (Tokyo only), shared types      |

Changes made on the way in, to reapply after copying the files again:

- Imports that pointed at the product's own modules (`@/lib/…`, `@/schema/RaceScenario`) now
  resolve inside this folder; the shared types live in `lib/types.ts`.
- `horseBody.ts` and `jockeyBody.ts` each gained a coarseness setting
  (`setHorseCoarseness`, `setJockeyCoarseness`): the mesh is built at a multiple of the
  product's cell size, 1.6 on a computer and 2.3 on a phone, which cuts a horse from about
  95,000 triangles to 43,000 or 26,000.
- `lib/courses/*.json` hold Tokyo only. The rail outlines are built from OpenStreetMap data
  (© OpenStreetMap contributors, ODbL), credited in
  `public/scene/CREDITS.md`.
- A few annotations for this repo's strict TypeScript, and one unused variable removed.
