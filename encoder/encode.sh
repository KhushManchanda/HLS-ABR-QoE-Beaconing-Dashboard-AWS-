#!/bin/bash

# HLS ABR Encoder - Creates adaptive bitrate ladder for streaming
# Usage: ./encode.sh input.mp4

set -e

INPUT="${1:-sample.mp4}"
OUTPUT_DIR="hls"

if [ ! -f "$INPUT" ]; then
  echo "Error: Input file '$INPUT' not found!"
  echo "Usage: $0 <input.mp4>"
  echo "Or run ./generate-sample.sh first to create a test video"
  exit 1
fi

echo "🎬 Encoding HLS ABR ladder from: $INPUT"
echo "📦 Output directory: $OUTPUT_DIR"

# Clean up previous output
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR"

# FFmpeg command for 3-rendition ABR ladder
# - 1080p @ 5 Mbps
# - 720p @ 3 Mbps
# - 480p @ 1.5 Mbps
# - 4-second segments
# - VOD playlist type

ffmpeg -i "$INPUT" \
  -filter_complex \
  "[0:v]split=3[v1][v2][v3]; \
   [v1]scale=w=1920:h=1080[v1out]; \
   [v2]scale=w=1280:h=720[v2out]; \
   [v3]scale=w=854:h=480[v3out]" \
  \
  -map "[v1out]" -c:v:0 libx264 -b:v:0 5M -maxrate:v:0 5.5M -bufsize:v:0 10M -preset fast -g 48 -sc_threshold 0 \
  -map a:0 -c:a:0 aac -b:a:0 192k -ar 48000 \
  \
  -map "[v2out]" -c:v:1 libx264 -b:v:1 3M -maxrate:v:1 3.3M -bufsize:v:1 6M -preset fast -g 48 -sc_threshold 0 \
  -map a:0 -c:a:1 aac -b:a:1 128k -ar 48000 \
  \
  -map "[v3out]" -c:v:2 libx264 -b:v:2 1500k -maxrate:v:2 1650k -bufsize:v:2 3M -preset fast -g 48 -sc_threshold 0 \
  -map a:0 -c:a:2 aac -b:a:2 96k -ar 48000 \
  \
  -f hls \
  -hls_time 4 \
  -hls_playlist_type vod \
  -hls_segment_filename "$OUTPUT_DIR/v%v/seg_%03d.ts" \
  -hls_segment_type mpegts \
  -master_pl_name master.m3u8 \
  -var_stream_map "v:0,a:0 v:1,a:1 v:2,a:2" \
  "$OUTPUT_DIR/v%v/prog_index.m3u8"

echo ""
echo "✅ Encoding complete!"
echo ""
echo "📁 Output structure:"
tree "$OUTPUT_DIR" 2>/dev/null || find "$OUTPUT_DIR" -type f | head -20
echo ""
echo "🎯 Master manifest: $OUTPUT_DIR/master.m3u8"
echo "🎥 Renditions:"
echo "   - v0: 1080p @ 5 Mbps"
echo "   - v1: 720p @ 3 Mbps"
echo "   - v2: 480p @ 1.5 Mbps"
