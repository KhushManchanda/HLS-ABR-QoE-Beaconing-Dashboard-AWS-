# Interview Prep: HLS ABR + QoE Beaconing Project

## 60-Second Elevator Pitch

"I built an end-to-end streaming pipeline that demonstrates how major broadcasters like FOX deliver live video at scale. The system encodes a video into multiple quality levels—1080p, 720p, and 480p—using FFmpeg to create HLS adaptive bitrate playlists. These segments are stored in S3 as origin storage and distributed through CloudFront CDN for global delivery. I instrumented a web player with quality-of-experience beaconing to capture critical metrics like time-to-first-frame, rebuffering events, and bitrate switches. These beacons flow to a serverless backend using API Gateway and Lambda, storing events in DynamoDB. Finally, I built an ops dashboard that aggregates these metrics in real-time, showing average startup latency, error rates, and rendition distribution—giving engineering teams the visibility they need to diagnose streaming issues before viewers complain."

---

## How This Maps to Real Broadcast Workflows

### Broadcast Signal → Encode/Package
**My Project:**
- Local MP4 → FFmpeg → HLS ABR ladder (1080p/720p/480p)
- Master manifest + variant manifests + .ts segments

**Production (FOX Super Bowl):**
- Live broadcast feed (SDI/RTMP) → AWS Elemental MediaLive
- Creates 10+ renditions (4K, 1080p60, 720p60, 480p, 360p)
- Packages as HLS, DASH, CMAF
- Just-in-time packaging for different DRM systems (Widevine, FairPlay)

**Key Concept:** Adaptive bitrate encoding creates multiple "rungs" on the quality ladder, allowing players to switch based on network conditions.

---

### Origin Storage
**My Project:**
- S3 bucket with .m3u8 manifests and .ts segments
- Lifecycle policies for segment deletion (optional)

**Production:**
- S3 or AWS Elemental MediaStore (optimized for video delivery)
- Multi-region replication for redundancy
- Segment generation at 2-4 second boundaries

**Key Concept:** The origin is the "source of truth" for content. CDNs pull from here and cache at edge locations.

---

### CDN Delivery
**My Project:**
- CloudFront distribution with Origin Access Control (OAC)
- Caches .ts segments (~4s each) for 24 hours
- Caches manifests for 1 hour

**Production:**
- Multi-CDN strategy (Akamai, Fastly, Cloudflare) for redundancy
- Geo-based routing to nearest edge server
- Segment cache TTLs tuned based on content type:
  - Live: 2-4 seconds
  - VOD: 24 hours+
- Regional edge caches for high-traffic events (e.g., Super Bowl)

**Key Concept:** CDNs reduce latency by serving content from geographically distributed servers. For a Super Bowl stream, 90%+ of traffic is served from cache, not origin.

---

### Player → QoE Beaconing
**My Project:**
- hls.js player captures:
  - TTFF (time to first frame)
  - Rebuffer events
  - Rendition changes
  - Fatal errors
- Beacons sent to API Gateway + Lambda → DynamoDB

**Production:**
- Players use hls.js, video.js, or native SDKs (iOS AVPlayer, Android ExoPlayer)
- Beacons include:
  - Startup time (TTFF)
  - Rebuffer count/duration
  - Bitrate ladder switches
  - CDN hostname (for multi-CDN analysis)
  - Device info (OS, browser, connection type)
  - Viewer session ID (for funnel analysis: started → playing → completed)
- Sent to **observability platforms**: Mux, Conviva, AWS CloudWatch RUM, Datadog
- High-volume pipelines use **Kinesis Firehose** → S3 → Athena for analytics

**Key Concept:** QoE metrics answer: "How good is the viewer experience?" Production teams monitor TTFF <2s, rebuffer ratio <0.5%, and completion rate >85%.

---

### Observability Dashboard
**My Project:**
- Dashboard shows:
  - Avg TTFF
  - Rebuffer count
  - Error count
  - Rendition distribution
  - Health indicator (green/yellow/red)

**Production:**
- Real-time dashboards in Grafana, Datadog, or custom UIs
- Alerts trigger on:
  - Error spike (>1% viewers)
  - TTFF degradation (>3s avg)
  - CDN cache hit ratio drop (<80%)
- Post-event analysis:
  - A/B testing new encodings
  - CDN performance comparison
  - Root cause analysis for outages

**Key Concept:** Observability turns raw beacons into actionable insights. During the Super Bowl, ops teams watch dashboards to detect issues (e.g., CDN edge failure) and route traffic to healthy regions.

---

## 5 Likely Interview Questions & Answers

### 1. "Why did you choose HLS over DASH?"

**Answer:**
"I chose HLS because it has **universal browser support**—Safari natively supports HLS, and hls.js polyfills it for Chrome/Firefox. DASH requires dash.js and isn't native anywhere. For this MVP, I prioritized **simplicity and compatibility**. In production, FOX likely uses both: HLS for Apple devices and DASH for Android, with a packager like AWS MediaPackage generating both from a single source."

**Follow-up:**
- **Interviewer:** "What about CMAF?"
- **You:** "CMAF (Common Media Application Format) unifies HLS and DASH by using fMP4 segments instead of MPEG-TS. It's the future because you can serve the **same segment files** to both HLS and DASH players, reducing storage costs. I used .ts in this MVP for compatibility, but I'd migrate to CMAF in production."

---

### 2. "How does adaptive bitrate switching work in your player?"

**Answer:**
"hls.js monitors the **download speed** of each segment. If it detects the network can't sustain the current bitrate (e.g., 5 Mbps), it **downswitches** to a lower rendition (e.g., 3 Mbps) to prevent rebuffering. The player maintains a **buffer** (ideally 10-30 seconds ahead of playback). If the buffer starts draining, it aggressively downswitches. If the buffer is full and network improves, it upswitches to higher quality. My beacon instrumentation captures these switches so I can track how often viewers are stuck at lower resolutions—a sign of poor network or CDN performance."

**Follow-up:**
- **Interviewer:** "What's a common bug in ABR logic?"
- **You:** "**Bitrate ladder thrashing**—the player rapidly switches up and down because the bandwidth estimate is unstable. This happens on fluctuating networks (e.g., mobile). The fix is **hysteresis**: require bandwidth to be consistently higher before upswitching, but downswitch immediately on drops."

---

### 3. "Your TTFF metric—what's considered 'good' and how would you optimize it?"

**Answer:**
"For live streaming, **<2 seconds TTFF** is the gold standard. For VOD, <1.5s is ideal. In my project, I measure TTFF from the `play` event to the `playing` event. To optimize it, I'd:
1. **Reduce manifest size**: Use `#EXT-X-START` to hint the player where to begin, avoiding parsing the entire VOD manifest.
2. **Preload key segments**: Use `<link rel=preload>` for the first segment and manifest.
3. **CDN edge caching**: Ensure manifests are cached at CDN edge for <50ms latency.
4. **Server-side playlist generation**: Pre-compute manifests instead of generating on-the-fly.
5. **WebAssembly decoders**: Use hls.js with WASM for faster startup (experimental).

I'd also **beacon TTFF by region and device** to identify if specific CDN edges or devices are slow."

**Follow-up:**
- **Interviewer:** "What if TTFF is slow only for mobile users?"
- **You:** "That suggests a **mobile-specific bottleneck**: slow DNS resolution, cell tower congestion, or initial segment being too large. I'd check if the **first segment is an I-frame-only segment** (smaller, faster to decode) vs. a full 4-second segment."

---

### 4. "How would you handle a rebuffering spike during the Super Bowl halftime show?"

**Answer:**
"First, I'd check my **dashboard's health indicator**—a sudden rebuffer spike would turn it yellow/red. I'd drill into:
1. **CDN cache hit ratio**: If it dropped, the origin might be overwhelmed. I'd check CloudFront metrics for `Origin Latency` spikes.
2. **Error count**: If errors spiked alongside rebuffers, it's likely a CDN edge failure. I'd check which edge location is affected and **route traffic to healthy edges** using Route 53 failover.
3. **Rendition distribution**: If viewers are clustering at low bitrates (480p), it means **network congestion**—either ISP-side or CDN-side.

Short-term fix: **Invalidate CDN cache** for affected segments to force re-fetch from origin. Long-term: **Pre-warm CDN cache** for high-traffic events by sending synthetic requests to edge locations before the event."

**Follow-up:**
- **Interviewer:** "What if the origin itself can't handle the load?"
- **You:** "That's why production uses **multi-origin redundancy**. AWS MediaPackage can pull from multiple Elemental MediaLive pipelines. If one origin fails, the CDN automatically fails over to a backup. I'd also use **S3 Transfer Acceleration** to speed up origin-to-CDN transfers during spikes."

---

### 5. "Walk me through how you'd debug a '403 Forbidden' error on your CloudFront distribution."

**Answer:**
"I'd follow this checklist:
1. **Check Origin Access Control (OAC)**: Verify the CloudFront distribution has an OAC attached and the **S3 bucket policy** grants `s3:GetObject` to CloudFront's service principal with a `Condition` on the distribution ARN.
2. **Verify distribution status**: Run `aws cloudfront get-distribution` to ensure it's `Deployed`, not `InProgress`. A common mistake is testing before deployment completes (10-15 min).
3. **Test S3 directly**: Try accessing the object via the S3 URL. If that also returns 403, the object doesn't exist or the bucket policy is wrong. If S3 works but CloudFront fails, it's an OAC issue.
4. **Check object key path**: Ensure the path in CloudFront matches the actual S3 key. For example, if the file is at `s3://bucket/hls/master.m3u8`, the CloudFront URL must be `https://d123.cloudfront.net/hls/master.m3u8`.
5. **Review CloudFront cache**: Use `curl -I` to check `X-Cache` headers. If it says `Error from cloudfront`, the origin returned an error. If it says `Miss from cloudfront`, CloudFront successfully fetched from S3, so the issue is likely transient.

I'd also check **CloudWatch Logs** for the distribution to see the exact origin response."

**Follow-up:**
- **Interviewer:** "You mentioned OAC. What's the difference from OAI?"
- **You:** "**OAI (Origin Access Identity)** is the legacy method. **OAC (Origin Access Control)** is newer and supports **Signature Version 4** for S3 requests, which is required for S3 buckets with certain security policies (e.g., SSE-KMS encryption). OAC is also easier to set up via CloudFormation/Terraform. AWS recommends migrating to OAC."

---

## Key Talking Points (Bonus)

### Why DynamoDB for Beacons?
- **Write-optimized**: Beacons are high-volume writes, low-latency reads. DynamoDB handles burst writes (1000s/sec) without provisioning.
- **TTL**: Auto-deletes old beacons after 7 days—no manual cleanup.
- **Alternative**: For production scale (millions of beacons), I'd use **Kinesis Firehose** → S3 → Athena for cost-effective analytics.

### Why API Gateway + Lambda?
- **Serverless**: No infrastructure to manage. Auto-scales to traffic.
- **Cost-effective**: Pay per request. For a small project, it's <\$1/month.
- **Alternative**: For lower latency, I'd use **Lambda Function URLs** (bypasses API Gateway).

### Why 4-Second Segments?
- **Trade-off**: Shorter segments (2s) = faster ABR switching but more requests. Longer segments (10s) = fewer requests but slower response to network changes.
- **4 seconds** is the industry sweet spot for live streaming. For VOD, 6-10s is common.

### How Would You Scale This to 10M Concurrent Viewers?
1. **Multi-CDN**: Use Akamai + Cloudflare + Fastly for redundancy.
2. **Origin Shield**: Add a middle-tier cache layer (e.g., AWS CloudFront Origin Shield) to reduce origin load.
3. **Beacon aggregation**: Batch beacons on the client (send every 30s) and use **Kinesis Firehose** instead of API Gateway for ingestion.
4. **Read replicas**: Use DynamoDB Global Tables for multi-region stats.
5. **Pre-warming**: Cache segments at CDN edges before the event starts.

---

## Confidence Boosters

- "I chose AWS services that mirror what FOX and other broadcasters use in production."
- "I focused on observability because debugging streaming issues without data is impossible."
- "This project taught me the **real-world trade-offs** in video delivery: cost vs. latency, quality vs. buffering, simplicity vs. scale."

Good luck with your interview! 🚀
