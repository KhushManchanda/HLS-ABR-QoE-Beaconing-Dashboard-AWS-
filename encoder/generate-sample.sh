#!/bin/bash

# Generate a 60-second test video for HLS encoding
# Creates color bars with timecode overlay

set -e

OUTPUT="sample.mp4"
DURATION=60

echo "🎨 Generating 60-second test video: $OUTPUT"

ffmpeg -f lavfi -i testsrc=duration=${DURATION}:size=1920x1080:rate=30 \
  -f lavfi -i sine=frequency=1000:duration=${DURATION} \
  -vf "drawtext=fontsize=60:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2:text='%{pts\:hms}':fontfile=/System/Library/Fonts/Supplemental/Arial.ttf" \
  -c:v libx264 -preset medium -crf 23 \
  -c:a aac -b:a 128k \
  -t $DURATION \
  -y "$OUTPUT"

echo "✅ Generated: $OUTPUT ($(du -h $OUTPUT | cut -f1))"
echo "🎬 Ready to encode with: ./encode.sh $OUTPUT"
