#!/bin/sh
set -eu

if [ $# -ne 1 ]; then
    echo "usage: $0 FOLDER" >&2
    exit 2
fi
out=$1
tmp=$(mktemp -d "${TMPDIR:-/tmp}/notes.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' INT TERM

vcsl=https://raw.githubusercontent.com/sgossner/VCSL/7f9e4b50cf48d03092cbcb8091c77bc67cd81409
vsco=https://raw.githubusercontent.com/sgossner/VSCO-2-CE/52ceb8232052f43e60090dbdccc6eff7d0252ac2

fetch() {
    dest="$out/$1/$2.s16"
    [ -s "$dest" ] && return 0
    curl -fsSL --retry 5 --retry-delay 2 ${range:+-r "$range"} -o "$tmp/$1-$2.wav" "$3"
    ffmpeg -nostdin -v error -y -i "$tmp/$1-$2.wav" -t "$4" -af "volume=${5}dB" -ar 48000 -ac 2 -c:a pcm_s16le -f s16le "$dest.part"
    mv "$dest.part" "$dest"
    rm -f "$tmp/$1-$2.wav"
}

group() {
    name=$1 base=$2 pre=$3 post=$4 secs=$5 gain=$6 range=$7
    shift 7
    mkdir -p "$out/$name"
    pids=
    count=0
    for pair in "$@"; do
        fetch "$name" "${pair%%=*}" "$base/$pre${pair#*=}$post.wav" "$secs" "$gain" &
        pids="$pids $!"
        count=$((count + 1))
        if [ $count -ge 6 ]; then
            for p in $pids; do wait "$p"; done
            pids= count=0
        fi
    done
    for p in $pids; do wait "$p"; done
}

group piano "$vcsl/Chordophones/Zithers/Grand%20Piano%2C%20Steinway%20B/Sus" JHPiano_Sus_Close_ _vl3_rr1 8 0 "0-2999999" \
    34=A%231 38=D2 40=E2 42=F%232 44=G%232 46=A%232 48=C3 50=D3 52=E3 54=F%233 56=G%233 58=A%233 60=C4 62=D4 64=E4 66=F%234 70=A%234 72=C5 74=D5 76=E5
group harp "$vsco/Strings/Harp" KSHarp_ _mf 5 12 "" \
    45=A2 48=C3 52=E3 55=G3 59=B3 62=D4 65=F4 69=A4 72=C5 76=E5 79=G5 83=B5
group pizzicato "$vsco/Strings/Cello%20Section/pizzT" pizzT_ _v2_RR1 2.5 4 "" \
    40=E1 43=G1 47=B1 50=D2 53=F2 57=A2
group violin "$vsco/Strings/Solo%20Violin/Arco%20Vib" LLVln_ArcoVib_ _f 8 4 "" \
    69=A4 72=C5 76=E5 79=G5 81=A5 84=C6
group violins "$vsco/Strings/Violin%20Section/susVib" VlnEns_susVib_ _v2 7 8 "" \
    66=F%233 69=A3 72=C4 76=E4 79=G4 83=B4 86=D5
group cellos "$vsco/Strings/Cello%20Section/susvib" susvib_ _v3_1 7 0 "" \
    40=E1 43=G1 47=B1 50=D2 53=F2 57=A2 60=C3 64=E3 67=G3
group clarinet "$vsco/Woodwinds/Clarinet/susLong" DCClar_susLong_ _v2_rr1_sum 7 12 "" \
    62=D3 65=F3 70=A%233
