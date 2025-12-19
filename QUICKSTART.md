# Quick Start Guide

## 🚀 Local Testing (5 minutes)

### 1. Generate and Encode Video

```bash
cd encoder

# Create a 60-second test video
./generate-sample.sh

# Encode to HLS ABR (3 renditions)
./encode.sh sample.mp4
```

**Output:** `hls/` directory with master.m3u8 and 3 quality levels

---

### 2. Test Locally (Optional)

```bash
# Start local HTTP server
python3 -m http.server 8000

# Open in browser or VLC
open http://localhost:8000/hls/master.m3u8
```

---

## ☁️ AWS Deployment (30-45 minutes)

### Prerequisites
- AWS CLI configured (`aws configure`)
- FFmpeg installed (`brew install ffmpeg`)

### Deployment Steps

Follow the comprehensive guide: **[infra/aws-setup.md](infra/aws-setup.md)**

**Quick summary:**
1. Create S3 buckets (HLS + site)
2. Upload HLS content with correct MIME types
3. Create DynamoDB table
4. Deploy Lambda functions
5. Create API Gateway
6. Create CloudFront distributions
7. Update site files with URLs
8. Test end-to-end

**Environment Variables You'll Set:**
```bash
export AWS_REGION=us-east-1
export BUCKET_HLS=your-hls-bucket-name
export BUCKET_SITE=your-site-bucket-name
export TABLE_NAME=qoe-beacons
```

---

## 🧪 Testing the Pipeline

### Open Player
```
https://YOUR-SITE-CLOUDFRONT/player.html
```

**Expected:**
- Video plays automatically
- Quality switches based on network
- Beacons appear in log (bottom section)

### Open Dashboard
```
https://YOUR-SITE-CLOUDFRONT/dashboard.html
```

**Expected:**
- Metrics update every 10 seconds
- Health light shows green
- Rendition distribution chart populated

---

## 🐛 Troubleshooting

If you encounter issues, check: **[infra/troubleshooting.md](infra/troubleshooting.md)**

**Common issues:**
- CloudFront 403 → OAC not configured
- CORS errors → API Gateway settings
- No beacons → Wrong API URL in player.html
- Video won't play → MIME types incorrect

---

## 📚 Documentation

- **[README.md](README.md)** - Full architecture and overview
- **[INTERVIEW_PREP.md](INTERVIEW_PREP.md)** - Interview talking points
- **[infra/aws-setup.md](infra/aws-setup.md)** - Deployment guide
- **[infra/troubleshooting.md](infra/troubleshooting.md)** - Common issues

---

## 💡 Interview Ready

**60-Second Pitch:**
"I built an end-to-end HLS streaming pipeline with adaptive bitrate delivery and quality-of-experience monitoring. It encodes video to multiple resolutions using FFmpeg, stores segments in S3, distributes via CloudFront, and instruments the player to beacon startup time, rebuffers, and errors to a serverless backend. The ops dashboard aggregates these metrics in real-time, showing health status—exactly how FOX monitors the Super Bowl stream."

**See full interview prep:** [INTERVIEW_PREP.md](INTERVIEW_PREP.md)

---

**Questions?** Check the troubleshooting guide or README.
