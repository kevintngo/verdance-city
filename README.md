# Verdance

Twelve districts of a solarpunk city in ink and watercolor, full of people, standing along one raised street with a second world beneath it. Every line, wash, and person is drawn by code written in the [Blood](https://github.com/anomalyco/blood) language, and the film's music is written and played by it too. No picture, photo, or image generator was used.

![The middle of Verdance](page/share.jpg)

**To look at it:** open [kevintngo.github.io/verdance-city](https://kevintngo.github.io/verdance-city/), or double-click `index.html`. Drag to move around, scroll or pinch to zoom, or use the arrow keys with `+` and `-`. The **Styles** button turns the city to sunset, a screen print, or snow.

| District | Above the street | Below the street |
| --- | --- | --- |
| Kitewind Farm | Flying turbines over turf roofs, wheat, and sheep | A chalk quarry with a treadwheel crane, and a gravity battery of hanging stones |
| The Waterworks | A rain-funnel tower, cascades, and tipping copper basins | A sunlit stepwell with swimmers and water carriers |
| Terrace Commons | Earthen homes, wind towers, and a family sorting the harvest | Hot springs in scalloped travertine pools |
| The Orchard | Fruit trees trained on a stepped wall, and strings of drying persimmons | A cider press fed by a flume of floating apples |
| The Commons | A blue-tiled grain exchange under tilting copper vanes | A granary hanging beneath the street over a meadow |
| Sky Farm | A red barn on top of a tower of growing floors and a maltings | Archaeologists digging up a car and a fuel pump |
| The Interchange | A suspended monorail, a cable car, and light rail under a wing-shaped roof | A domed station on two levels |
| Canal Quarter | A swimming canal between gabled houses, and a tile workshop | Stepped bathing pools joined by weirs |
| Retrofit | Old concrete blocks with a wheat mural, a repair shop, and a slide | A skate bowl and a band in an amphitheater |
| The Sun Market | Rivers of dyed cloth pouring down a tower | Weavers on hanging decks above a camel caravan |
| The Biome | A dome of mango trees, bananas, and flooded rice beds | Swimmers in a cenote, and a windlass raising water |
| The Saltern | A wind pump lifting brine up a tall timber tower | Colored salt pans and workers raking white salt |

## What is where

- `src/`: all the drawing. `src/rooms/` holds the twelve districts and their people. `src/city/` holds the shared buildings, plants, and machines, and most of the landscape behind them. `src/worlds.blood` holds the styles, `src/takes.blood` the shots of the film, and `src/music/` the music.
- `page/`: the finished drawings, packed for the browser. The scripts `town.js`, `moving.js`, `glass.js`, and `panel.js` only load them, place them, and handle the mouse and the styles; the inking itself runs as Blood compiled to WebAssembly.
- `pictures/`: the whole city in three rows. `pictures/for-x/` has each district as a JPEG under 5 MB, ready to post.
- `film/`: the film, its music, and the script that fetches the recorded notes.

The film and its music are too large for the repository, so they are not in it. The commands below make them again.

## Draw it again

You need Blood 0.0.26 in `~/.blood` or on your path, and `wasm-ld` from LLVM.

    ./build.sh                      the page and the pictures
    ./build.sh page grove           only the orchard, for the page
    ./build.sh pictures             only the pictures

Drawing everything takes several minutes. `.tools/` holds the built drawing program.

## Change a district or add one

A district is one file in `src/rooms/` and several more that start with its name. After a change, run `./build.sh page DISTRICT` and reload the page.

A new district needs a line each in `plots`, `make`, `move_part`, and `stage_of` in `src/sheet.blood`, and one in `src/city/drifts.blood` for how snow lies beneath it. One meter is one unit, and adults are about 1.5 m tall.

## The film and its music

    ./build.sh film

This makes a film of a minute and a half that travels through the city, cut to the beat of its music. It needs [ffmpeg](https://ffmpeg.org).

The music was written for this city, and Blood plays it from recorded notes. The grand piano comes from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL), and the violin, violins, cellos, harp, and clarinet from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios. Both are in the public domain (CC0). They are not part of this project; `film/notes.sh` downloads them.

`src/takes.blood` lists the shots: which district, how many bars, and where the view starts and ends.
