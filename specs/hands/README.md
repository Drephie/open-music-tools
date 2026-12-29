# Hands

**Status (2026-12-27): Drephie chose the MakeHuman hand and said yes to all the hands ("Yes, use them"). After that yes Drephie asked for the right materials (real glass in Liquid Glass and in the Chordigits icon) and for no wrong spaces between bent fingers: both are done. The new Chordigits icon is on the home page since 2026-12-27 ("Yes, put it in"). On 2026-12-27 Drephie asked for the hands in every tool, one at a time: Chordigits' How to play has them, Learn a Song's loading screen and How it works, and Choordination's welcome, How it works and loading wheels. Where two hands are explained, the left hand stands on the left and the right on the right, and the page says which mode is shown (Drephie). All three are online since 2026-12-27 (v164), and this folder is on `main` since then too, so the hands can be made again (Drephie).**

Look at them: `python3 -m http.server 8000`, then http://localhost:8000/specs/hands/preview.html

| Picture | What it is | For |
|---|---|---|
| `piano-right`, `piano-left` | a hand on C D E F G | Learn a Song |
| `sign-1` … `sign-5` | counting; the thumb counts only in 5 | Chordigits, I to V |
| `sign-6`, `sign-7` | thumb and little finger; index and little finger | Chordigits, VI and VII |
| `sign-fist` | closed hand | Chordigits, silence |
| `sign-6-asl`, `sign-7-asl` | sign language's 6 and 7: thumb on the little finger, thumb on the ring finger | Chordigits' other hand signs |
| `chordigits-hands` | all of Chordigits' signs side by side in one picture, small: greys, their outline (`-shape`), glass | `chordigits/hands*.webp` |
| `chordigits-colors` | the hand with 1 to 3 colour fingers up: palm, back, sideways (nine pictures, made from `left-palm-1` to `left-edge-3`); same three files | `chordigits/hands-colors*.webp`, in the song guide |
| `choordination-hands` | `left-pinch` and `pinch` side by side, small: greys, `-shape`, glass | `choordination/hands*.webp`, used by `choordination/hands.css` |
| `learn-hands` | both piano hands in one picture, each on its own C to G, an octave apart: 324.5 x 196 mm (greys, `-shape`, `-shadow`, glass) | `learn-a-song/hands*.webp`, placed by `learn-a-song/hands.js` |
| `left-palm`, `left-back`, `left-edge` | palm, back, side of the left hand | Chordigits' other hand: major, minor, as the key has it |
| `pinch`, `left-pinch` | thumb and index tips together | Choordination |
| `chordigits-card-glass.webp`, `chordigits-card.svg` | the home page's Chordigits icon with the real hands, in glass and flat | Home page |

Each hand is two pictures: `name.webp` (matt, in greys, coloured by the theme) and `name-glass.webp` (Liquid Glass).

## Where the hand comes from

[MakeHuman](https://github.com/makehumancommunity/mpfb2)'s body model, **CC0: any use, no credit needed** (its LICENSE.md, part C, and the header of `base.obj`). `model/hand.json` is only the right hand and forearm, the average of its African, Asian and European women and men in equal parts, so it is nobody's hand in particular. Nothing is loaded from another site.

- `model/extract.py`: how `hand.json` was taken out of the MakeHuman files.
- `model/hand.js`: bends the hand. A pose says where the wrist is and which key each fingertip touches; the joints are worked out from that, and the skin of every fingertip rests on its key.
- `model/light.js`: takes the matt picture, in soft light, with plain WebGL (no library).
- `model/glass.js`: takes the glass picture: light is followed through the hand, with the lamps and colours of the site's glass icons. The right hand is blue glass, the left clear (smoky on the keys, or it would vanish on white). The fingertips that count or play are lit.
- `model/flat.js`: draws the flat icon from the same two posed hands. Bent fingers are full shapes split by one thin line, as wide everywhere.
- `make.py`: `python3 specs/hands/make.py` makes the pictures again, in the Chrome on this Mac (all of them, or only the names you give it, e.g. `sign-1 chordigits-card`). It says if a fingertip can't reach its key (for a sign: if the thumb can't reach its place).
- `model/signs.js`: the signs in the air. A sign says how much each finger is bent and where the thumb goes. Folded fingers widen until they press against each other.

A new pose: add it to `POSES` in `model/hand.js` (on the keys) or `SIGNS` in `model/signs.js` (in the air), to `DONE` in `model/make.html`, and its lines to `hand.css`. A left hand is the mirror of a right one.

## Using a hand in a tool

- Copy the hand's `.webp`, its `-glass.webp`, for the piano its `-shadow.webp`, and the lines of `hand.css` into the tool or `shared/`. `specs/` is not part of the site's saved files. The 3D model is not needed there.
- In Liquid Glass `hand.css` shows the glass picture as it is; a browser only fetches the one it shows. The other pictures are greys: `hand.css` gives them the theme's colour, never a skin tone. Rouge has a fixed plum, because mixes of its own colours look like skin.
- `piano-right.json` is in mm: `box` is where the picture goes and `tips` where the numbers go. x = 0 is the middle of the thumb's key, y = 0 the front edge of the white keys, down is positive, and a white key is 23.5 wide. The keyboard must have real proportions: black keys start 50 from the front and are 13.7 wide.
- `piano-left` works the same way; there x = 0 is the middle of the C its little finger plays.
- The signs are right hands as their owner sees them on screen, in the mirror picture of the camera. They have no shadow picture (leave `hand-cast` out). Each is 184 x 288 mm at the same scale, so they can take each other's place. Don't flip a glass one for the other hand: the left ones are clear glass, with their own pictures.
- The Chordigits icon on the home page: `chordigits-card.svg` is the SVG of its card in the root `index.html`, `chordigits-card-glass.webp` is `chordigits/card-liquid.webp`. After changing it here, copy both again and run `python3 tests/tools/site-lists.py`. The older icon makers still have the old hands: don't use them for this card.
- **Safari:** never use one picture as a background and as a mask at once: it fetched it about 150 times (2026-12-27). Give the outline its own file, as `chordigits-hands-shape.webp`. `hand.css` still does it the old way.
- The colour `--hand` is in `shared/ui/themes.css` for each theme.
- After changing Chordigits' signs: `python3 specs/hands/make.py chordigits-hands`, copy the three files to `chordigits/hands.webp`, `hands-shape.webp` and `hands-glass.webp`, then run `site-lists.py`.
- In the camera's mirror picture the thumb of a left palm is on the right, and of a left hand's back on the left.
- `preview.html` is the example.

## Checked

- On the keys, every fingertip's skin is on its key (within half a mm).
- The matt piano hands, `sign-4`, `sign-5` and the pinch are byte for byte the pictures Drephie said yes to. The signs with folded fingers changed after it, because Drephie asked.
- In Chrome: all of them large and at phone width in Liquid Glass; the flat icon, both hands with numbers 1 to 5 and five of the signs, small, in all eight themes. In WebKit (Safari's engine), at phone width: the glass hands on the keys and the first signs. **Not on a real phone.**

## Known faults

- The fingers are a little thinner than average (18.5 mm at the middle joint of the middle finger; the survey below says 20.9).
- The nails are the same colour as the skin, so they hardly show at phone size (the numbers cover them there).
- The finger pads don't flatten on the keys, nor against each other in the pinch.
- In the closed hand, a sliver of knuckle shows at the outer edge of the index and of the little finger.

## The other models

| | Model | Licence | Joints | Verdict |
|---|---|---|---|---|
| **A** | [MakeHuman's hand](https://github.com/makehumancommunity/mpfb2) (`base.obj`, its rig weights, six body targets) | CC0: any use, no credit needed ([LICENSE.md](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md), part C, and the header of `base.obj`) | yes | **Chosen.** Real knuckles, tendons and nails; bends into any pose; both hands by mirroring |
| **B** | [Female Hand](https://sketchfab.com/3d-models/female-hand-90f5d595a70e4b58ab52c3cfffb8fcbe) by yuzutarou | CC BY as Sketchfab lists it: credit the maker (note the version when downloading) | no | The most beautiful, but frozen in one open pose. Needs a Sketchfab account to download |
| **C** | [WebXR generic hand](https://www.npmjs.com/package/@webxr-input-profiles/assets) | MIT: keep the notice | yes | Works, but no nails and rougher |

Not taken further: Blender's *Human Base Meshes* (its download page lists CC0, seen only in a search result; no joints; the page refuses automatic visits, so the hand was not seen); Meta's [MHR](https://github.com/facebookresearch/MHR) (Apache 2.0, a whole body in special files); BlendSwap's *Hands Rigged* by SparrowHawk (listed CC0, needs an account). Not allowed: anything CC BY-NC (non-commercial), like the anatomical hand on GitHub.


## What was wrong with the hands so far

Every flat hand came from one source: the capsule model of the glass Chordigits card, traced as thick strokes around a five-point palm.

- **Chordigits card and its flat icons** (root `index.html`, `cdg-left` / `cdg-right`): fingers of one width, with no joints and no taper. They split almost at the knuckle, in V-shaped slits, when real skin splits about 2 cm further on. The thumb is a straight stick from the wrist, with no root, no web and no joint. The palm is a flat-cut trapezoid with no wrist. The counting hand's fist is a stack of pills.
- **The rejected Learn a Song hand** (`loading-A.png`, `keysHand` in the loading-screens mock-up): that same open palm, seen from the wrong side, laid flat on the keys. So no curved fingers, no nails, splayed fingers over the black keys, a palm 2.5 keys wide (a real one is about 3.6), and no wrist.
- The Chordigits logo, `chordigits/`, `choordination/` and `learn-a-song/` have no drawn hand (level bars, rings, a keyboard with dots).

- **The first new drawing here** (2026-12-23), a hand built from measured bones by code: every size was right and Drephie still found it "awful". It is not kept here. Hands are not made from formulas any more.

## The facts

An average adult hand: halfway between the women's and the men's mean, in mm. [1] unless marked.

| | thumb | index | middle | ring | little |
|---|---|---|---|---|---|
| Fingertip above the wrist crease | 96.5 | 172.6 | 186 | 172.4 | 138.8 |
| Free length of the finger, from its crease | 66.6 | 72.5 | 80.5 | 75.7 | 61.5 |
| Width at the middle joint (thumb: its joint) | 22.3 | 21.5 | 20.9 | 19.9 | 17.9 |
| Width at the end joint | | 18.7 | 18.5 | 17.2 | 16.1 |

- **Hand:** 186 long, 85 wide at the knuckles, palm 105.7 long, wrist 61.4 wide. Fingers are widest at the middle joint and narrow towards the tip.
- **Fingertips make an arc:** middle longest, index and ring almost level 14 behind it, the little finger 47 behind.
- **Knuckles make an arc too**, falling away towards the little finger. The finger starts at the knuckle, inside the hand: the crease where it looks like it starts is 14 to 20 further on. [2] From the back a finger looks longer than from the palm, because the web slopes.
- **Webs** above the wrist crease: thumb-index 66, index-middle 105.5, middle-ring 105, ring-little 92. They are round, not pointed.
- **Folds:** the middle joint's fold is over the joint; the end joint's is just before it.
- **Thumb:** starts near the wrist, below the palm, and lies on its side: on a piano its nail faces away from the fingers.
- **At the piano:** the wrist is bent back a little, about 11° [3]. The thumb tip is 32 to 45 behind the middle fingertip, so pianists curve the long fingers to keep all five on the white part of the keys. From above, a curved finger looks about 70 % as long as a flat one (seen in the photos).

### Sources

1. T. M. Greiner, *Hand Anthropometry of U.S. Army Personnel*, Natick TR-92/011, 1991 (1,304 women, 1,003 men). US government report, approved for public release: public domain. [Text](https://archive.org/stream/DTIC_ADA244533/DTIC_ADA244533_djvu.txt)
2. Bugbee and Botte, *Surface anatomy of the hand*, Clin Orthop Relat Res, 1993. Only the abstract read, for its numbers.
3. Goebl and Palmer, *Temporal control and hand movement efficiency in skilled music performance*, [PLOS ONE 2013](https://doi.org/10.1371/journal.pone.0050901), CC BY 4.0.

Photos, from Wikimedia Commons. **Only looked at:** none is copied, traced or saved here, so nothing needs a credit in the tools.

- A. *Hands of Théodore Dubois*, Paul Berger, public domain (back and palm of an open hand)
- B. *Hupfeld piano played (2018-10-04 @pxhere 1546039)*, CC0 (playing, from above)
- C. *Lauberger & Gloss keyboard in black and white (Unsplash)*, Lukas Budimaier, CC0 (playing, the player's view)
