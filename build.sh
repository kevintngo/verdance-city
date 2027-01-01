#!/bin/sh
set -eu
cd "$(dirname "$0")"

places="windfarm spillway stepwell terraces springs grove commons skyfarm transit canal retrofit skatepark bazaar dome cenote saltern"

what=${1:-all}
[ $# -gt 0 ] && shift
blood=$(command -v blood || echo "$HOME/.blood/bin/blood")
linker=$(command -v wasm-ld || echo "$PWD/.tools/lld/bin/wasm-ld")
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$linker}"
bake=.tools/bake
mkdir -p .tools page pictures/for-x film

ink() {
    if [ -z "${BLOOD_CC:-}" ] && [ -x .tools/lld/bin/clang ]; then BLOOD_CC=$PWD/.tools/lld/bin/clang; export BLOOD_CC; fi
    "$blood" build town.web --target wasm32-unknown-unknown --emit cdylib -o .tools/ink.wasm
    "$bake" ink page .tools/ink.wasm
    "$bake" loading page
    "$bake" icon page/icon.png
}

draw() {
    "$bake" cast page "$1"
    "$bake" page page "$1"
    for kind in fill dusk air; do "$bake" chart page $kind "$1"; done
}

in_pairs() {
    job=$1
    shift
    while [ $# -gt 0 ]; do
        "$job" "$1" & one=$!
        if [ $# -gt 1 ]; then "$job" "$2" & wait $!; shift; fi
        wait $one
        shift
    done
}

picture() {
    n=0
    for p in $places; do
        n=$((n + 1))
        [ "$p" = "$1" ] && break
    done
    "$bake" portrait "pictures/for-x/$(printf %02d $n)-$1.jpg" "$1" 3200
}

pictures() {
    if [ $# -gt 0 ]; then in_pairs picture "$@"; return; fi
    "$bake" share page/share.jpg
    "$bake" portrait pictures/city.jpg town 4000
    "$bake" view pictures/for-x/film-cover.jpg 3840 2160 1 town:-5:-1:70:100
    in_pairs picture $places
}

needs_ffmpeg() {
    command -v ffmpeg >/dev/null || { echo "The film and its music need ffmpeg" >&2; exit 1; }
}

music() {
    needs_ffmpeg
    sh film/notes.sh .tools/notes
    BLOOD_CPU=native "$blood" build town.music.main -o .tools/score
    .tools/score .tools/notes film/music.wav
}

case $what in
    all|page|ink|styles|pictures|music|film|tools) ;;
    *) echo "usage: ./build.sh [all | page [PLACE ..] | ink | styles | pictures [PLACE ..] | music | film | tools]" >&2; exit 1 ;;
esac

[ "$what" = music ] || BLOOD_CPU=native "$blood" build town.bake.main -o "$bake"

case $what in
    tools) ;;
    ink) ink ;;
    styles) "$bake" styles page ;;
    all|page)
        [ $# -gt 0 ] || { ink; "$bake" styles page; set -- $places; }
        in_pairs draw "$@"
        [ "$what" = page ] || pictures ;;
    pictures) pictures "$@" ;;
    music) music ;;
    film)
        music
        "$bake" film - | ffmpeg -y -v error -f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 60 -i - -i film/music.wav \
            -vf "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709" \
            -c:v libx264 -profile:v high -preset slow -crf 18 -maxrate 16M -bufsize 32M \
            -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
            -c:a aac -b:a 320k -movflags +faststart -shortest film/verdance-city.mp4 ;;
esac

chmod -R a+rX page pictures film
