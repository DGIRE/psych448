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

---

## The atlas layer (`data/atlas/`)

Regions, tracts and network bundles, all on the same ICBM152 grid as the brain
shells above. No warping was needed: the Brodmann atlas and the tractography
were already in that space.

```
data/atlas/
  index.json             descriptions, network membership, volumes, centers
  regions/<id>.mesh.gz   65 meshes (52 Brodmann across 26 areas, 13 subcortical)
  tracts/<id>.mesh.gz    14 meshes (7 named tracts x 2 sides)
  bundles/<net>.lines.gz 8 streamline bundles, ~1,600 lines each
```

### Sources

| Layer | Source |
|---|---|
| Brodmann areas | Mai & Majtanik v1.0 (2020), as distributed with AFNI. Area names come from the `VALUE_LABEL_DTABLE` inside the NIfTI, not a hand-typed mapping |
| Subcortical | PSYCH 332 anatomical atlas (left only; right mirrored) |
| Tracts & bundles | Diffusion tractography from `Winter 2025/Content/`, left hemisphere |
| Network membership | The `.txt` manifests in `Winter 2025/Content/Networks/` |
| Descriptions | `Winter 2025/Content/Tables/UPLOAD/READY/COMPREHENSIVE/*.xlsx` |

Substitutions, all flagged in `index.json` under `source`: the atlas has no left
BA 19 and no BA 13, so those come from the Winter 2025 masks; BA 13 right and
all right-sided tracts and subcortical structures are mirrored from the left.

### Streamline format

Same spirit as the mesh format, but delta-coded within each line.

```
uint32  nStreamlines
uint32  nPoints          (total across all lines)
uint16  pointsPerLine[nStreamlines]
int16   x[nPoints]       delta-coded within each line, 1/8 mm
int16   y[nPoints]
int16   z[nPoints]
```

`lineScale = 0.125`. Decode with a `DataView` — the planes are not 2-byte
aligned after the odd-length header. Lines are colored by direction, the way
diffusion images normally are: red left-right, green front-back, blue up-down.

### Deep links into the viewer

`brain.html` reads these query parameters and opens the named items on load:

```
brain.html?region=ba9-l,ba9-r      one or more region ids
brain.html?tract=af-l,slf-l        one or more tract ids
brain.html?network=cen             a whole network: its regions and tracts
brain.html?bundle=cen              a network's streamlines only
```

Ids are the keys in `index.json`; network and bundle names are case-insensitive.
The brain drops to 16% opacity as soon as the first atlas item appears, and a
"Showing" panel on the right lists what is loaded.
