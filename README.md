# PSYCH 448 — Mysteries of the Frontal Cortex

A static site. Open `index.html`; no build step and no server-side anything.

    index.html                      landing page
    brain.html                      the 3D viewer
    assets/css/site.css             the whole theme
    assets/js/brain3d.js            the viewer
    assets/vendor/three-0.160.1/    three.js r160 (MIT, LICENSE kept)
    data/brain-3d/                  the MNI-aligned meshes

## Where the brain data comes from

`data/brain-3d/` was copied from the PSYCH 332 site
(`01_NEW PSYCH332 WEBSITE/psych332/data/brain-3d/`), so everything is already in
the same MNI space and lines up with anything else built on that template.

Four meshes are used here:

| file | layer | vertices |
|---|---|---|
| `brain.mesh.gz`   | Brain  | 47,973 |
| `scalp.mesh.gz`   | Head   | 18,102 |
| `skull.mesh.gz`   | Skull  | 30,203 |
| `muscles.mesh.gz` | Tissue | 12 muscle groups plus the jaw |

`index.json` is a trimmed copy of the PSYCH 332 original — the geometry header
and the muscle table only. The region list was left out on purpose.

## The mesh format

Each `.mesh.gz` is gzipped binary, decoded in `meshGeometry()`:

* vertex positions are delta-coded `int16` in 1/64 mm, stored plane by plane
  (all low bytes, then all high bytes, x then y then z);
* triangle indices are delta-coded `int32`, also plane by plane;
* a position is `cumulative * meshScale + meshOrigin[axis]`, giving MNI
  millimeters with **x** right, **y** anterior, **z** superior.

Two things to keep in mind when adding more:

* the camera is **z-up** (`camera.up.set(0, 0, 1)`), matching MNI;
* `muscles.mesh.gz` packs many parts into one file, and each part needs
  `translate(0, 0, -index.lift)` — the shells do not.

## Still to come

White matter tracts and individual regions are deliberately **not** loaded yet.
When they are, the pieces already exist in the PSYCH 332 data folder:
`regions/<id>.mesh.gz` with the region table in that site's full `index.json`,
plus `cortex.mesh.gz` and `deep.mesh.gz` for parcellated surfaces.
