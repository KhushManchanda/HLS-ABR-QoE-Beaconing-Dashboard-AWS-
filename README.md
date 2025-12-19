# HLS ABR + QoE Beaconing Dashboard (AWS)

## Executive Summary

This project is a **production-ready MVP streaming pipeline** that demonstrates how major broadcasters like FOX deliver adaptive bitrate video at scale. It covers the complete workflow from encoding to delivery to observability:

1. **Encode** a video into HLS adaptive bitrate (ABR) ladder with 3 quality levels (1080p, 720p, 480p)
2. **Store** HLS segments and manifests in AWS S3 (origin storage)
3. **Distribute** content via CloudFront CDN for low-latency global delivery
4. **Play** video using hls.js with automatic quality switching based on network conditions
5. **Monitor** quality-of-experience (QoE) metrics through client-side beacon instrumentation
6. **Observe** aggregated health metrics in a real-time operations dashboard
7. **Learn** how this architecture maps to real broadcast workflows like Super Bowl streaming

**Build Time:** 1-2 hours | **Cost:** AWS Free Tier friendly (~\$0-5/month) | **Tech Stack:** FFmpeg, HTML/JS, Lambda, DynamoDB, CloudFront

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         ENCODING (Local Machine)                         │
│                                                                          │
│  ┌──────────┐         ┌─────────────┐           ┌──────────────────┐   │
│  │ Input    │ FFmpeg  │ HLS Encoder │           │ Output: HLS ABR  │   │
│  │ Video    ├────────>│             ├──────────>│                  │   │  
│  │ (MP4)    │         │ 3 Renditions│           │ master.m3u8      │   │
│  └──────────┘         │ 1080p/720p  │           │ v0/prog_index... │   │
│                       │ /480p       │           │ v1/prog_index... │   │
│                       │ 4s segments │           │ v2/prog_index... │   │
│                       └─────────────┘           │ *.ts segments    │   │
│                                                  └──────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
                                   │
                                   │ Upload
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         ORIGIN STORAGE (AWS S3)                          │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │ S3 Bucket: HLS Content                                         │    │
│  │  ├── hls/master.m3u8      (Content-Type: application/vnd...)   │    │
│  │  ├── hls/v0/*.ts          (Content-Type: video/mp2t)           │    │
│  │  ├── hls/v1/*.ts                                               │    │
│  │  └── hls/v2/*.ts                                               │    │
│  └────────────────────────────────────────────────────────────────┘    │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │ S3 Bucket: Static Site                                         │    │
│  │  ├── player.html          (HLS.js video player)                │    │
│  │  └── dashboard.html       (Ops dashboard)                      │    │
│  └────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
                                   │
                                   │ CloudFront pulls from S3
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      CDN DELIVERY (CloudFront)                           │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │ Distribution 1: HLS Content                                  │      │
│  │  • Caches .ts segments (24h TTL)                             │      │
│  │  • Caches manifests (1h TTL)                                 │      │
│  │  • Origin Access Control (OAC) for S3 security               │      │
│  │  • HTTPS only                                                │      │
│  └──────────────────────────────────────────────────────────────┘      │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │ Distribution 2: Static Site                                  │      │
│  │  • Serves player.html and dashboard.html                     │      │
│  │  • Low TTL for HTML (5min) for quick updates                 │      │
│  └──────────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────────┘
                                   │
                                   │ HTTPS
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          BROWSER (End User)                              │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │ Player (player.html)                                           │    │
│  │  • hls.js loads master.m3u8                                    │    │
│  │  • ABR algorithm switches between 1080p/720p/480p             │    │
│  │  • Monitors buffer, playback position, current level          │    │
│  │                                                                │    │
│  │  📡 QoE Beacon Events:                                         │    │
│  │     ├── play_request     (user initiated playback)            │    │
│  │     ├── first_frame      (TTFF in ms)                          │    │
│  │     ├── rebuffer         (buffering event + position)          │    │
│  │     ├── rendition_change (ABR switch from/to level)           │    │
│  │     └── fatal_error      (stream failure details)             │    │
│  └────────────────────────────────────────────────────────────────┘    │
│                                   │                                      │
│                                   │ POST /beacon (JSON)                  │
│                                   ▼                                      │
│  ┌────────────────────────────────────────────────────────────────┐    │
│  │ Dashboard (dashboard.html)                                     │    │
│  │  • Fetches GET /stats every 10s                                │    │
│  │  • Displays:                                                   │    │
│  │     ├── Avg TTFF (ms)                                          │    │
│  │     ├── Rebuffer count                                         │    │
│  │     ├── Error count                                            │    │
│  │     ├── Rendition distribution (%)                             │    │
│  │     └── Health light (green/yellow/red)                        │    │
│  └────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
                                   │
                                   │ HTTPS
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   QoE BACKEND (API Gateway + Lambda)                     │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │ API Gateway (HTTP API)                                       │      │
│  │  • POST /beacon  ──> Lambda: beacon-handler                  │      │
│  │  • GET /stats    ──> Lambda: stats-handler                   │      │
│  │  • CORS enabled for browser access                           │      │
│  └──────────────────────────────────────────────────────────────┘      │
│                                   │                                      │
│                                   ▼                                      │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │ Lambda: beacon-handler.js                                    │      │
│  │  • Validates beacon structure                                │      │
│  │  • Stores in DynamoDB with TTL (7 days)                      │      │
│  │  • Returns 200 OK                                            │      │
│  └──────────────────────────────────────────────────────────────┘      │
│                                   │                                      │
│                                   ▼                                      │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │ Lambda: stats-handler.js                                     │      │
│  │  • Queries DynamoDB for last 5 minutes                       │      │
│  │  • Aggregates metrics:                                       │      │
│  │     ├── Avg TTFF (from first_frame events)                   │      │
│  │     ├── Rebuffer count                                       │      │
│  │     ├── Error count                                          │      │
│  │     └── Rendition distribution                               │      │
│  │  • Returns JSON                                              │      │
│  └──────────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────────┘
                                   │
                                   │ Read/Write
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    DATA STORAGE (DynamoDB)                               │
│                                                                          │
│  ┌──────────────────────────────────────────────────────────────┐      │
│  │ Table: qoe-beacons                                           │      │
│  │  • Primary Key: id (sessionId_timestamp_random)              │      │
│  │  • Attributes:                                               │      │
│  │     ├── timestamp (ISO string)                               │      │
│  │     ├── sessionId (viewer session)                           │      │
│  │     ├── event (play_request, first_frame, rebuffer, ...)    │      │
│  │     ├── data (event-specific payload)                        │      │
│  │     └── ttl (auto-delete after 7 days)                       │      │
│  │                                                              │      │
│  │  • GSI: timestamp-index (for time-range queries)             │      │
│  └──────────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Quick Start

### 1. Encode Video

```bash
cd encoder
./generate-sample.sh          # Create a test video (or use your own MP4)
./encode.sh sample.mp4         # Encode to HLS ABR
```

**Output:**
```
hls/
├── master.m3u8               # Master playlist
├── v0/ (1080p @ 5 Mbps)
│   ├── prog_index.m3u8
│   └── seg_*.ts
├── v1/ (720p @ 3 Mbps)
│   └── ...
└── v2/ (480p @ 1.5 Mbps)
    └── ...
```

---

### 2. Deploy to AWS

Follow the comprehensive step-by-step guide in **[infra/aws-setup.md](infra/aws-setup.md)**. It covers:

1. Create S3 buckets (HLS content + static site)
2. Upload HLS content with correct MIME types
3. Create DynamoDB table for beacons
4. Deploy Lambda functions (beacon handler + stats aggregator)
5. Create API Gateway endpoints
6. Create CloudFront distributions with OAC
7. Update site files with CloudFront and API URLs
8. Upload player and dashboard

**Estimated Time:** 30-45 minutes

---

### 3. Test the Pipeline

**Open Player:**
```
https://YOUR-SITE-CLOUDFRONT-DOMAIN/player.html
```

**Open Dashboard:**
```
https://YOUR-SITE-CLOUDFRONT-DOMAIN/dashboard.html
```

**Expected Behavior:**
1. Player loads and displays video
2. hls.js switches between renditions based on network
3. Beacons are sent on play, first frame, rebuffers, rendition changes
4. Dashboard updates every 10 seconds with aggregated metrics
5. Health indicator shows green (operational)

---

## Project Structure

```
HLS ABR + QoE Beaconing Dashboard (AWS)/
│
├── README.md                    # This file
├── INTERVIEW_PREP.md            # Interview story + Q&A
│
├── encoder/
│   ├── encode.sh                # FFmpeg encoding script (HLS ABR)
│   └── generate-sample.sh       # Create test video
│
├── site/
│   ├── player.html              # HLS video player with QoE beaconing
│   └── dashboard.html           # Ops dashboard for health metrics
│
├── lambda/
│   ├── beacon-handler.js        # POST /beacon - stores beacons
│   ├── stats-handler.js         # GET /stats - aggregates metrics
│   └── package.json             # AWS SDK dependencies
│
└── infra/
    ├── aws-setup.md             # Step-by-step AWS deployment guide
    └── troubleshooting.md       # Common issues and fixes
```

---

## How This Maps to Real Broadcast Workflows

### FOX Super Bowl Streaming Architecture

| **Component**        | **This Project**                        | **Production (FOX)**                                |
|----------------------|-----------------------------------------|-----------------------------------------------------|
| **Source**           | Local MP4 file                          | Live broadcast feed (SDI/RTMP from stadium)         |
| **Encoder**          | FFmpeg (3 renditions)                   | AWS Elemental MediaLive (10+ renditions + DRM)      |
| **Package Format**   | HLS (.ts segments)                      | HLS, DASH, CMAF                                     |
| **Origin Storage**   | S3 bucket                               | AWS Elemental MediaStore / S3 multi-region          |
| **CDN**              | CloudFront (single)                     | Multi-CDN (Akamai + Fastly + Cloudflare)            |
| **Player**           | hls.js (web)                            | hls.js, video.js, native iOS/Android players        |
| **QoE Beacons**      | API Gateway + Lambda + DynamoDB         | Conviva / Mux / CloudWatch RUM → Kinesis            |
| **Observability**    | Custom dashboard (HTML/JS)              | Grafana / Datadog / Splunk                          |
| **Scale**            | 100s concurrent viewers                 | 10M+ concurrent viewers                             |

**Key Insight:** Your project uses the **same architectural patterns** as production systems, just scaled down for learning and MVP purposes.

---

## What You'll Learn

### Technical Skills
- ✅ **FFmpeg:** Create adaptive bitrate ladders for streaming
- ✅ **HLS:** Understand master manifests, variant playlists, and .ts segments
- ✅ **CloudFront:** Configure CDN distributions with Origin Access Control
- ✅ **S3:** Serve video content with correct MIME types
- ✅ **Lambda + API Gateway:** Build serverless APIs for high-volume beaconing
- ✅ **DynamoDB:** Store time-series QoE data with TTL for auto-expiration
- ✅ **hls.js:** Instrument a video player for observability

### Streaming Concepts
- ✅ **ABR (Adaptive Bitrate):** How players switch quality based on network
- ✅ **TTFF (Time to First Frame):** Critical startup latency metric
- ✅ **Rebuffering:** Detection and measurement of stall events
- ✅ **CDN Caching:** Segment vs. manifest cache strategies
- ✅ **QoE (Quality of Experience):** What metrics matter for viewer satisfaction

### Production Best Practices
- ✅ **Origin Access Control (OAC):** Secure S3 access from CloudFront
- ✅ **CORS:** Enable cross-origin requests for beaconing
- ✅ **TTL (Time-to-Live):** Auto-expire old data in DynamoDB
- ✅ **Serverless Scaling:** Handle burst traffic with Lambda
- ✅ **Observability First:** Build dashboards BEFORE issues happen

---

## Common Pitfalls (And How to Avoid Them)

### 1. CloudFront 403 Errors
**Cause:** Origin Access Control not configured or bucket policy missing.  
**Fix:** See [infra/troubleshooting.md](infra/troubleshooting.md#1-cloudfront-403-forbidden-errors)

### 2. Wrong MIME Types
**Cause:** S3 defaults to `binary/octet-stream` unless you specify.  
**Fix:** Use `--content-type` when uploading .m3u8 and .ts files.

### 3. CORS Errors on Beacons
**Cause:** API Gateway CORS not enabled or Lambda missing headers.  
**Fix:** Ensure API Gateway has `AllowOrigins=*` and Lambda returns CORS headers.

### 4. hls.js Manifest Loading Errors
**Cause:** CloudFront not deployed yet or incorrect path.  
**Fix:** Wait for `aws cloudfront wait distribution-deployed` to complete.

**See full troubleshooting guide:** [infra/troubleshooting.md](infra/troubleshooting.md)

---

## Interview Preparation

This project is **interview-ready**. If you're interviewing for streaming engineering roles (e.g., at FOX, Disney+, Netflix, YouTube), this demonstrates:

1. **End-to-end understanding:** You know the full pipeline from encode to delivery to observability.
2. **Production patterns:** You use the same AWS services as real broadcast systems.
3. **Observability mindset:** You didn't just build a player—you instrumented it and built a dashboard.

**60-Second Pitch:**  
See [INTERVIEW_PREP.md](INTERVIEW_PREP.md) for a polished elevator pitch and answers to 5 common technical questions.

**Sample Questions Covered:**
- Why HLS over DASH?
- How does ABR switching work?
- What's a good TTFF metric and how do you optimize it?
- How would you debug a rebuffering spike during a live event?
- What's the difference between OAI and OAC?

---

## Cost Breakdown (AWS Free Tier)

| **Service**          | **Free Tier**                  | **Expected Usage**         | **Cost**      |
|----------------------|--------------------------------|----------------------------|---------------|
| S3 Storage           | 5 GB                           | ~1 GB (HLS + site)         | $0            |
| S3 Requests          | 20,000 GET, 2,000 PUT          | <10,000 GET                | $0            |
| CloudFront           | 1 TB data transfer (first yr)  | <10 GB                     | $0            |
| Lambda               | 1M requests, 400K GB-sec       | <100K requests             | $0            |
| DynamoDB             | 25 GB storage, 25 read/write   | <1 GB                      | $0            |
| API Gateway          | 1M requests                    | <50K requests              | $0            |

**Total Monthly Cost:** ~**$0-2** for light testing.  
**Note:** After free tier, costs scale with traffic. For 1M video views, expect ~$50-100.

---

## Next Steps

### For Learning
1. **Experiment with segment sizes:** Try 2s vs. 6s segments and observe ABR behavior.
2. **Add more renditions:** Include 360p for mobile or 4K for high-end devices.
3. **Test on poor networks:** Use Chrome DevTools network throttling to simulate 3G.
4. **Analyze DynamoDB data:** Query beacons by session ID to track viewer journeys.

### For Production
1. **Multi-CDN:** Add Cloudflare or Akamai for redundancy.
2. **DRM:** Integrate AWS Elemental MediaPackage for Widevine/FairPlay encryption.
3. **Live streaming:** Use AWS Elemental MediaLive to ingest a live RTMP feed.
4. **Advanced observability:** Send beacons to Kinesis Firehose → S3 → Athena for big data analytics.
5. **A/B testing:** Compare different ABR algorithms or encoding parameters.

---

## Resources

- **FFmpeg HLS Guide:** https://trac.ffmpeg.org/wiki/Creating%20HLS%20Streams
- **hls.js Documentation:** https://github.com/video-dev/hls.js/
- **AWS Elemental MediaLive:** https://aws.amazon.com/medialive/
- **CloudFront OAC Setup:** https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
- **HLS Spec (RFC 8216):** https://datatracker.ietf.org/doc/html/rfc8216

---

## License

MIT License - Feel free to use this project for learning, portfolios, or interviews.

---

## Troubleshooting

If you encounter issues:
1. Check [infra/troubleshooting.md](infra/troubleshooting.md)
2. Review CloudWatch Logs for Lambda functions
3. Use browser DevTools Network tab to inspect beacon requests
4. Verify CloudFront distributions are fully deployed

---

## Acknowledgments

This project demonstrates streaming architecture patterns used by:
- **FOX Sports** (Super Bowl, World Cup streaming)
- **Disney+** (global VOD platform)
- **Netflix** (adaptive bitrate pioneering)
- **YouTube** (live and VOD at scale)

Built as an educational MVP to bridge the gap between theory and real-world production systems.

---

**Happy Streaming! 🎬🚀**
