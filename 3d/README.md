# Hold Out 3D

The same game as Hold Out, played from behind the survivor's shoulder in a 3D forest. It has no rules of its
own: the rules (`../src/sim`), the menus and sounds (`../src/ui`), online play (`../src/net`) and the timing of
visits, sightings and tracks (Phaser-free parts of `../src/game`) are the 2D game's files, imported as they are.
The two games keep separate saves.

    npm ci && npm ci --prefix 3d     # once, from the repository's root
    npm run dev --prefix 3d          # play it locally; add ?local=1 for a practice run with no network
    npm run check --prefix 3d        # types, tests, build
    npm run build --prefix 3d && npm run e2e --prefix 3d    # plays it in headless Chromium, laptop and phone

How it fits together: `vite.config.ts` hands the shared interface this folder's world, saves, opening cards and
engine wherever it asks for the 2D ones (`swapWorld`). `World3D.ts` runs the frame and the controls, `land.ts`
turns the map's tiles and heights into ground and water, `plants.ts`, `camp.ts`, `animals.ts`, `people.ts`,
`rides.ts` and `room.ts` draw what's on it, and `sky.ts` does light and weather. Models are made in
code. The ground, bark, boughs, leaves, ferns, grass and the shapes of the stones come from free (CC0) photos and scans
(`art/CREDITS.md`), loaded by `photos.ts`; a photo that doesn't arrive is painted in code instead, as every other
texture is (`paint.ts`). The title screen's two pictures are screenshots of the game. `pace.ts` watches frame times and trades sharpness, shadows, lake reflections (`mirror.ts`) and how far the forest is drawn for smoothness, a step at a time.

A rules change in `../src/sim` reaches both games. A new structure, animal or work pose there needs a model here.
