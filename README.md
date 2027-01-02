# PSYCH 448 — Mysteries of the Frontal Cortex

A static site. Open `index.html`; no build step and no server-side anything.

    index.html                      landing page
    brain.html                      the 3D viewer
    regions.html                    region reference
    tracts.html                     tract reference
    networks.html                   network reference
    lesions.html                    frontal lesion cases and studies, with one mapped example
    atlas.html                      where the data comes from
    video.html                      the frame renderer behind the network films
    assets/css/site.css             the whole theme
    assets/js/brain3d.js            the viewer and its browse panel
    assets/js/atlas.js              the atlas loader
    assets/js/pages.js              the reference pages
    assets/js/lesions.js            the Lesion Studies page
    assets/js/video.js              the film choreography
    assets/vendor/three-0.160.1/    three.js r160 (MIT, LICENSE kept)
    data/brain-3d/                  the MNI-aligned head and brain shells
    data/atlas/                     regions and tracts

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
and the muscle table only.

## The mesh format

Each `.mesh.gz` is gzipped binary, decoded in `meshGeometry()`:

* vertex positions are delta-coded `int16` in 1/64 mm, stored plane by plane
  (all low bytes, then all high bytes, x then y then z);
* triangle indices are delta-coded `int32`, also plane by plane — the three
  corners are written as `diff(v1)`, then `v2 - v1`, then `v3 - v1`, each as
  four byte-planes of length `3 * nFaces`;
* a position is `cumulative * meshScale + meshOrigin[axis]`, giving MNI
  millimeters with **x** right, **y** anterior, **z** superior.

`meshScale` is `0.015625` and `meshOrigin` is `[-102, -140, -76]`.

Two things to keep in mind when adding more:

* the camera is **z-up** (`camera.up.set(0, 0, 1)`), matching MNI;
* `muscles.mesh.gz` packs many parts into one file, and each part needs
  `translate(0, 0, -index.lift)` — the shells do not.

If you write a new encoder, round-trip it before trusting it. The byte layout
above is easy to get subtly wrong (interleaving the low and high bytes per axis
instead of writing all lows then all highs renders as enormous spikes rather
than failing), so decode what you just wrote and check a known centroid.

---

## The atlas layer (`data/atlas/`)

Regions and tracts, all on the same ICBM152 1 mm grid as the brain shells above.
No warping was needed.

```
data/atlas/
  index.json             descriptions, network membership, volumes, centers
  regions/<id>.mesh.gz   96 meshes (78 Brodmann across 39 areas, 18 subcortical)
  tracts/<id>.lines.gz   40 streamline sets (21 named tracts, 8,349 streamlines)
  lesions/               the lesion example: mesh, severed streamlines, and its numbers
```

About 1.8 MB in total. Every tract renders as streamlines; there are no tract
meshes and no whole-network bundles any more.

Regions carry a `group` of `frontal` (30), `cortex` (48) or `subcortical` (18),
which is what the color scheme and the films key off.

### Sources

| Layer | Source |
|---|---|
| Brodmann areas | `Resources/Neuroanatomy/All BA/` — 78 bilateral masks, 39 areas by 2 sides, already on the site's grid |
| Subcortical | `Resources/Neuroanatomy/subcortical nii/` — 8 masks, each split at the midline (see below) |
| Named tracts | `Resources/Neuroanatomy/All WM/` — named `.trk` tractography, filtered to the frontal-relevant subset |
| Nucleus accumbens, hypothalamus | PSYCH 332 anatomical atlas — not present in the Neuroanatomy set |
| Network membership | Remapped onto the new ids from the `.txt` manifests in `Winter 2025/Content/Networks/` |
| Descriptions | `Winter 2025/Content/Tables/UPLOAD/READY/COMPREHENSIVE/*.xlsx` |

The Brodmann masks arrived on exactly the grid the site already used — 157 x 189
x 136, affine `[[-1,0,0,78],[0,-1,0,76],[0,0,1,-50]]` — so they went in as they
are. BA 9 left lands at centroid (-23.6, 43.3, 30.7), against (-26, 45, 30) for
the area it replaced.

Area names come from the `VALUE_LABEL_DTABLE` inside the NIfTI headers, not a
hand-typed mapping. The label values are not themselves BA numbers, so read that
table rather than assuming.

### The subcortical masks are bilateral despite their names

Every file in `subcortical nii/` is named `_Left` or `_Right`, and every one of
them actually covers both sides: `Caudate_Left` has its centroid at x = -0.8 mm,
on the midline. Each mask is therefore split at x = 0 into a true left and right
structure, which is why nothing here is mirrored. Seven structures split that
way (amygdala, caudate, globus pallidus, hippocampus, putamen, subthalamic
nucleus, thalamus); the cerebellum is kept whole as a midline object.

### The streamline frame needed a z offset

The `.trk` files declare `voxel_order: LPS` with an identity `affine_to_rasmm`,
and their z coordinates run negative, so they do not drop straight onto the mask
grid. The correction is

    voxel = (x, y, z + 99)

then the mask affine.

That offset was not guessed. Scoring candidate offsets by "are the points inside
the brain" picks 134-136, which puts the arcuate fasciculus at z = 87.5 — above
the skull. Scoring instead by **how many tract endpoints land in gray matter**
picks 99: **82.6% of endpoints in gray matter at +99, against 35.4% at +136**.
With +99 the corticospinal tract spans z = -54.9 to 79.0, which is what it
should do. If you add more tractography, score it the same way; "inside the
brain" is too weak a test to separate these.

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
aligned after the odd-length header. Each named tract is drawn in its own color,
assigned by group so that association, projection and commissural fibers read
apart; they are no longer direction-colored.

### Picking things in the viewer

The right-hand column of `brain.html` has one scrolling list per category —
Brodmann areas, subcortical regions, tracts, networks. `L` and `R` put that side
on the brain and take it off again; a network's `+` opens all of its regions and
tracts at once. Active buttons carry the item's own color. Below the lists,
"Showing" has an opacity slider and a remove button for each item.

A network may name a tract either by its full id (`atr-l`) or by its base name
(`atr`); `addNetwork` accepts both, and must not append a side to an id that
already carries one.

### Why the atlas layers look right from every angle

Everything the atlas adds — regions and tracts alike — shares one `renderOrder`
and writes to the depth buffer unless it is nearly see-through (opacity 0.35 or
less). That matters: these materials are all `transparent`, and a transparent
material that does not write depth is ordered by `renderOrder` alone, not by
where it actually sits in space. With a separate order per kind, a network's
streamlines sat below the regions and were painted over wherever the two
overlapped on screen, whatever the camera angle — measured at one point as 65%
of the dorsal attention bundle's pixels being overwritten. Sharing one order and
letting depth decide makes occlusion follow the geometry, so it flips correctly
as the brain is rotated.

If you add a new kind of atlas object, give it `ATLAS_ORDER` and the same
`writesDepth(opacity)` rule rather than an order of its own.

### Deep links into the viewer

`brain.html` reads these query parameters and opens the named items on load:

```
brain.html?region=ba9-l,ba9-r      one or more region ids
brain.html?tract=af-l,slf2-l       one or more tract ids
brain.html?network=cen             a whole network: its regions and tracts
brain.html?impact=lesion-example   the lesion with every area and tract it touches, in red
brain.html?lesion=lesion-example,severed   the lesion example and the streamlines it cuts
brain.html?...&view=right          left, right, front, back, top or bottom
```

Ids are the keys in `index.json` and are case-insensitive. The brain drops to
16% opacity as soon as the first atlas item appears, and a "Showing" panel on
the right lists what is loaded.

---

## Links to and from Canvas

Every page links to the Winter 2027 Canvas course (`canvas.uw.edu/courses/1950414`) in the menu and
footer, and the landing page links to its syllabus. For a new term, search for `1950414` and replace
the number. Canvas links back from its home page, and from its syllabus by class session:
`lesions.html`, `lesions.html#people`, `brain.html?network=dmn`, `brain.html?network=cen`,
`brain.html?tract=uf-l,uf-r` and `brain.html?graph=hubs`. Keep those addresses working.

## The graph theory page and the "Nodes and edges" layer

`graph.html` walks through the ideas of Lecture 11, first on the practice network and then on a
brain. `brain.html` has the same brain graph as a 3D layer, under **Layers**.

| File | What it does |
|---|---|
| `data/atlas/graph.json` | 82 nodes, 492 edges and every measure, worked out ahead of time |
| `assets/js/graph-data.js` | Loads the graph. Names each measure, and turns it into a size and a color |
| `assets/js/graph3d.js` | The 3D layer: two instanced meshes, four menus, labels |
| `assets/js/graph.js` | The page. Works out the practice network's numbers live |
| `tools/build_graph.py` | Builds `graph.json`. Needs `numpy` and `networkx` |

**Where the graph comes from.** The ENIGMA Toolbox structural connectome (Larivière et al., 2021),
an average of Human Connectome Project scans with 68 cortical and 14 subcortical regions. The 492
strongest connections are kept, 12 per region on average. This is the graph on the Lecture 11
slides, and the build script stops if any region's degree or betweenness differs from the slides.
It is **not** the site's own tractogram and its regions are **not** the Brodmann areas.

**How each measure is worked out.** Paths count steps, so edge strength plays no part in
betweenness, closeness or efficiency. Strength is the toolbox's log-scaled weight, stretched to
0 to 1. Groups are the best of 3,000 Louvain runs (modularity 0.415), and repeat runs move a few
regions. Group mixing is the participation coefficient. Rich-club membership and hub types are
taken from van den Heuvel and Sporns (2011), not computed here.

**Opening the layer from a link.** `brain.html?graph=NAME`, where NAME is `plain`, `degree`,
`betweenness`, `club`, `hubs`, `groups` or `frontal`. Or give five choices joined by dots: node
size, node color, edge size, edge color, edges shown, as in `?graph=degree.group.strength.mixing.all`.

## The Lesion Studies page (`lesions.html`)

The page covers frontal lesions in general: six territories, single cases, debates, one mapped example and a
filtered library. Text and references are the `AREAS`, `CASES` and `LIT` arrays in `assets/js/lesions.js`. The
territory pictures are `assets/img/lesion-<key>.webp`, captured from the 3D viewer.

### The mapped example

`data/atlas/lesions/` holds three files. `lesion-example.mesh.gz` uses the mesh format above and
`severed.lines.gz` the streamline format; both are registered under `lesions` in `index.json`, so they
load through `atlas.add('lesion', id)` with the same `ATLAS_ORDER` and depth rule as everything else.
`lesion-example.json` holds the numbers the page prints.

`hits` on the lesion's entry in `index.json` lists what `?impact=` opens: six Brodmann areas and all 16 tracts.
Ten of those tracts are ordinary site tracts. The other six (`slf1-r`, `drt-crossed`, `drt-r`, `reticular-r`,
`cingfph-r`, `cc-body`) exist only here and are marked `hidden`, so they stay out of the browse lists.

When `atlas.js`, `brain3d.js` or `lesions.js` changes, change the `?v=` after its name in `brain.html`,
`brain3d.js` and `lesions.html`. That makes browsers fetch the new file instead of reusing an old one.

Those numbers follow the method of the Lesion Quantification Toolkit (Griffis et al., 2021), rewritten in
Python on this atlas. A region's score is the share of its voxels inside the lesion; a tract's score is the
share of its streamlines that touch it. The reference is all 106 files in `All WM`, 15,805 streamlines, of
which the site shows a subset. A network's severity pools its right-sided and midline tracts: 30% or more is
substantial, 10 to 30% moderate, under 10% slight.

30 of the 47 left-right tract pairs in `All WM` are exact mirror images of each other, the frontal aslant and
arcuate tracts among them. Treat right-sided results for those tracts as a flipped left hemisphere.

---

## The network films (`video.html`)

`video.html` plus `assets/js/video.js` render the eight network films that live
in `Resources/Network Videos/`. The page animates nothing by itself: it exposes

```js
window.VID = { ready, setTime(t), duration, fps, counts, labels }
```

and a driver sets the time and screenshots each frame, so a given frame is
reproducible and a run can be restarted without drift.

Forty seconds at 30 fps, 1200 frames, in five phases:

| t | what happens |
|---|---|
| 0 - 12 s  | one full orbit, head and brain semitransparent |
| 12 - 20 s | the head fades out as the camera keeps turning |
| 20 - 30 s | a clipping plane sections the brain away, back to front |
| 30 - 34 s | the camera settles on a left lateral view |
| 34 - 40 s | labels grow out of their structures |

The camera turns 720 degrees in total so that it lands back at left lateral
(`az0 = Math.PI`) at t = 30.

Frontal regions are red, other cortex blue, subcortical green. Tracts are white
and take on the color of whatever they approach: a 4 mm grid holds a multi-source
breadth-first distance field seeded from every region vertex, and each streamline
vertex blends white toward its nearest region's group color over 38 mm.

Labels are boxed, in two columns, with a long leader line, and are positioned by
the edge they grow from rather than by a measured width — measuring
`offsetWidth` while the box is still animating clips it against the right edge.

Rendering is the slow part. `antialias: false` and `THREE.FrontSide` on the
shells took a frame from 943 ms to 346 ms, and `page.screenshot` is about six
times faster than screenshotting the canvas element (52 ms against 321 ms).

Each network folder holds six files: the film at 1920x1080 and 960x540, and the
first and last frame as stills at both sizes.
