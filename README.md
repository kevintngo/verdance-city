# Verdance

Sixteen places of a solarpunk city in ink and watercolor, each with its own shape, spread across an open sheet of paper. Every line, wash, and person is drawn by code written in the [Blood](https://github.com/anomalyco/blood) language, and the film's music is written and played by it too. No picture, photo, or image generator was used.

![The middle of Verdance](page/share.jpg)

**To look at it:** open [kevintngo.github.io/verdance-city](https://kevintngo.github.io/verdance-city/), or double-click `index.html`. Drag to move around, scroll or pinch to zoom, or use the arrow keys with `+` and `-`. The **Styles** button turns the city to sunset, a screen print, or snow.

| Place | What is in it |
| --- | --- |
| Kitewind Farm | A turf-roofed farmhouse beside wheat and sheep pasture, with one flying turbine on a long tether |
| The Waterworks | A lone rain-funnel tower pouring a single fall of water onto a wheel at its foot |
| The Stepwell | Stone stairs descending in a broad V to a turquoise pool where people fetch water, wash cloth, and swim |
| Terrace Commons | Kitchen gardens climbing a long slope to a vaulted earthen house, where a family sorts the harvest |
| The Hot Springs | A diagonal chain of scalloped travertine pools stepping down from a rocky spring, with bathers and light steam |
| The Orchard | A great persimmon tree over low stone terraces, where pickers harvest the fruit and geese wander below |
| The Commons | A tall blue-tiled portal under a turquoise onion dome, framing a grain exchange beneath swaying copper vanes |
| Sky Farm | A red barn with a blue solar roof on a wide farm deck cantilevered over a narrow tower, with a maltings at work inside |
| The Monorail Halt | A suspended monorail gliding under a long arched truss that reaches out from a single pylon |
| The Weir Baths | A long chain of blue-tiled bathing pools spilling over low curved weirs, with one gabled pavilion on the bank |
| Retrofit | Stepped concrete blocks rising to a wheat mural, with painters on an outside stair and a repair shop below |
| The Skate Park | Skaters riding a sunken concrete run that sweeps up into a tall painted bowl |
| The Sun Market | Long lengths of dyed cloth hanging in a deep curve between two towers, above dye vats, stalls, and a laden camel |
| The Biome | A broad glass dome sheltering a mango tree above curved rice terraces fed by a waterfall |
| The Cenote | Swimmers in a limestone chamber, in the daylight falling through an opening spanned by a wooden windlass |
| The Saltern | A broad field of rose, apricot, and celadon salt pans, with a timber wind-pump tower at its far corner |

## What is where

- `src/`: all the drawing. `src/rooms/` holds the sixteen places and their people. `src/layout.blood` says where each one sits on the page, and `src/vignette.blood` lets its ground fade into the paper. `src/city/` holds the shared buildings, plants, and machines. `src/worlds.blood` holds the styles, `src/takes.blood` the shots of the film, and `src/music/` the music.
- `page/`: the finished drawings, packed for the browser. The scripts `town.js`, `moving.js`, `glass.js`, and `panel.js` only load them, place them, and handle the mouse and the styles; the inking itself runs as Blood compiled to WebAssembly.
- `pictures/`: the whole city. `pictures/for-x/` has each place as a JPEG under 5 MB, ready to post.
- `film/`: the film, its music, and the script that fetches the recorded notes.

The film and its music are too large for the repository, so they are not in it. The commands below make them again.

## Draw it again

You need Blood 0.0.26 in `~/.blood` or on your path, and `wasm-ld` from LLVM.

    ./build.sh                      the page and the pictures
    ./build.sh page grove           only the orchard, for the page
    ./build.sh pictures             only the pictures

Drawing everything takes several minutes. `.tools/` holds the built drawing program.

## Change a place or add one

A place is one file in `src/rooms/` and several more that start with its name. `stepwell`, `springs`, `skatepark`, and `cenote` share helpers with `spillway`, `terraces`, `retrofit`, and `dome`. After a change, run `./build.sh page PLACE` and reload the page.

A new place needs a line in `src/layout.blood` and one each in `make`, `move_part`, `stage_of`, and `cover_of` in `src/sheet.blood`. The last says where snow can lie. One meter is one unit, and adults are about 1.5 m tall.

## The film and its music

    ./build.sh film

This makes a film of a minute and a half that travels through the city, cut to the beat of its music. It needs [ffmpeg](https://ffmpeg.org).

The music was written for this city, and Blood plays it from recorded notes. The grand piano comes from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL), and the violin, violins, cellos, harp, and clarinet from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios. Both are in the public domain (CC0). They are not part of this project; `film/notes.sh` downloads them.

`src/takes.blood` lists the shots: which place, how many bars, and where the view starts and ends.
