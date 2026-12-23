#!/bin/bash
# finish.sh : wait for every segment, join, add sound, make the web copy, measure
for i in 1 2 3 6 7 8 9 10; do while [ ! -f fin/$i.ok ]; do sleep 2; done; done; for i in 4 5; do while [ ! -f finv/$i.ok ]; do sleep 2; done; done
for i in 1 2 3 4 5 6 7 8 9 10; do d=fin; [ $i = 4 -o $i = 5 ] && d=finv; echo "file '$PWD/$d/$i.mp4'"; done > finv/list.txt
ffmpeg -y -v error -f concat -safe 0 -i finv/list.txt -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart finv/final.mp4
ffmpeg -y -v error -i finv/final.mp4 -c:v libx264 -preset medium -crf 24 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart finv/web.mp4 &
VIDEO=1 python3 measure.py finv/final.mp4 finv/sheet.jpg
ffprobe -v error -show_entries stream=codec_type,codec_name,duration -of csv=p=0 finv/final.mp4
ffmpeg -hide_banner -nostats -i finv/final.mp4 -map 0:a -af ebur128=peak=true:framelog=quiet -f null - 2>&1 | grep -E "I:|Peak:"
wait; ls -la finv/*.mp4; echo ALLDONE
