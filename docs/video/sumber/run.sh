#!/bin/bash
# run.sh <lang> <W> <H> <N> <dir> : every shot is its own segment; 4 workers, 1 thread each; skips finished segments
export OMP_NUM_THREADS=1
printf '%s\n' 2 1 4 10 8 9 3 7 6 5 | xargs -P4 -I{} sh -c "[ -f $5/{}.ok ] || { python3 film.py $1 $2 $3 $4 video $5/{}.mp4 {} && touch $5/{}.ok; }"
for i in 1 2 3 4 5 6 7 8 9 10; do [ -f $5/$i.ok ] || { echo "MISSING $i"; exit 1; }; echo "file '$i.mp4'"; done > $5/list.txt && ffmpeg -y -loglevel error -f concat -safe 0 -i $5/list.txt -c copy -movflags +faststart $5/film.mp4 && echo DONE
