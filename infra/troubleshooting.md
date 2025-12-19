# Troubleshooting Guide

Common issues and fixes for the HLS ABR streaming pipeline.

---

## 1. CloudFront 403 Forbidden Errors

### Symptom
Accessing HLS content or site files via CloudFront URL returns `403 Forbidden`.

### Root Causes & Solutions

#### A. Origin Access Control (OAC) Not Configured
**Fix:** Ensure OAC is created and associated with the CloudFront distribution, and S3 bucket policy grants access.

```bash
# Verify OAC is attached to distribution
aws cloudfront get-distribution --id $DIST_ID \
  --query 'Distribution.DistributionConfig.Origins.Items[0].OriginAccessControlId'

# Check S3 bucket policy
aws s3api get-bucket-policy --bucket $BUCKET_HLS
```

**Expected bucket policy:**
```json
{
  "Effect": "Allow",
  "Principal": {
    "Service": "cloudfront.amazonaws.com"
  },
  "Action": "s3:GetObject",
  "Resource": "arn:aws:s3:::YOUR-BUCKET/*",
  "Condition": {
    "StringEquals": {
      "AWS:SourceArn": "arn:aws:cloudfront::ACCOUNT_ID:distribution/DIST_ID"
    }
  }
}
```

#### B. Distribution Not Fully Deployed
**Fix:** Wait for CloudFront deployment to complete (10-15 minutes).

```bash
aws cloudfront wait distribution-deployed --id $DIST_ID
```

#### C. Wrong S3 Object Key Path
**Fix:** Verify file exists at expected path.

```bash
# List objects
aws s3 ls s3://$BUCKET_HLS/hls/ --recursive

# Test direct S3 URL (should fail if OAC is working)
curl -I https://$BUCKET_HLS.s3.amazonaws.com/hls/master.m3u8
```

---

## 2. Incorrect MIME Types for HLS Files

### Symptom
- Browser fails to load .m3u8 manifests
- hls.js error: "Manifest could not be loaded"
- Video segments don't play

### Root Cause
S3 uploads default to `binary/octet-stream` instead of proper video MIME types.

### Solution
Re-upload with correct Content-Type headers:

```bash
# .m3u8 manifests
aws s3 cp hls/master.m3u8 s3://$BUCKET_HLS/hls/master.m3u8 \
  --content-type "application/vnd.apple.mpegurl" \
  --metadata-directive REPLACE

# .ts segments
find hls -name "*.ts" | while read file; do
  aws s3 cp "$file" "s3://$BUCKET_HLS/$file" \
    --content-type "video/mp2t" \
    --metadata-directive REPLACE
done
```

### Verify
```bash
# Check Content-Type
aws s3api head-object \
  --bucket $BUCKET_HLS \
  --key hls/master.m3u8 \
  --query 'ContentType'

# Should return: "application/vnd.apple.mpegurl"
```

---

## 3. CORS Errors on Beacon POST

### Symptom
Browser console shows:
```
Access to fetch at 'API_URL/beacon' from origin 'CLOUDFRONT_URL' has been blocked by CORS policy
```

### Root Cause
API Gateway CORS not configured correctly.

### Solution A: Re-create API with CORS

```bash
aws apigatewayv2 update-api \
  --api-id $API_ID \
  --cors-configuration \
    AllowOrigins="*",AllowMethods="GET,POST,OPTIONS",AllowHeaders="Content-Type"
```

### Solution B: Verify Lambda CORS Headers

Ensure Lambda functions return CORS headers:

```javascript
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

return {
  statusCode: 200,
  headers,
  body: JSON.stringify(data)
};
```

### Solution C: Handle OPTIONS Preflight

Lambda must handle OPTIONS requests:

```javascript
if (event.requestContext.http.method === 'OPTIONS') {
  return {
    statusCode: 200,
    headers,
    body: ''
  };
}
```

---

## 4. hls.js Manifest Loading Errors

### Symptom
Player shows error: "Cannot load M3U8: undefined"

### Debugging Steps

#### Check CloudFront URL
```bash
# Test manifest directly
curl -I https://$CF_DOMAIN/hls/master.m3u8

# Should return 200 OK with Content-Type: application/vnd.apple.mpegurl
```

#### Check Browser Console
Look for specific hls.js error codes:
- `MANIFEST_LOAD_ERROR`: Network issue or 404
- `MANIFEST_PARSING_ERROR`: Invalid M3U8 syntax
- `NETWORK_ERROR`: CloudFront or S3 access issue

#### Verify Manifest Structure
```bash
# Download and inspect
curl https://$CF_DOMAIN/hls/master.m3u8

# Should contain:
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-STREAM-INF:BANDWIDTH=5000000...
v0/prog_index.m3u8
...
```

#### Check Relative Paths
Ensure variant manifests use relative paths (not absolute):
```
✅ Correct: v0/prog_index.m3u8
❌ Wrong: /hls/v0/prog_index.m3u8
```

---

## 5. Lambda Function Not Invoked

### Symptom
- API Gateway returns `500 Internal Server Error`
- No logs in CloudWatch for Lambda function

### Solution A: Check Lambda Permissions

```bash
# Grant API Gateway permission to invoke Lambda
aws lambda add-permission \
  --function-name qoe-beacon-handler \
  --statement-id apigateway-invoke-$(date +%s) \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:$AWS_REGION:*:$API_ID/*"
```

### Solution B: Verify Integration

```bash
# List routes
aws apigatewayv2 get-routes --api-id $API_ID

# Check integration
aws apigatewayv2 get-integration \
  --api-id $API_ID \
  --integration-id $INTEGRATION_ID
```

### Solution C: Check Lambda Logs

```bash
# View recent logs
aws logs tail /aws/lambda/qoe-beacon-handler --follow
```

---

## 6. DynamoDB Access Denied

### Symptom
Lambda returns `User is not authorized to perform: dynamodb:PutItem`

### Solution
Attach DynamoDB policy to Lambda role:

```bash
cat > lambda-dynamodb-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:Scan",
        "dynamodb:Query"
      ],
      "Resource": [
        "arn:aws:dynamodb:$AWS_REGION:*:table/$TABLE_NAME",
        "arn:aws:dynamodb:$AWS_REGION:*:table/$TABLE_NAME/index/*"
      ]
    }
  ]
}
EOF

aws iam put-role-policy \
  --role-name qoe-lambda-role \
  --policy-name DynamoDBAccess \
  --policy-document file://lambda-dynamodb-policy.json
```

---

## 7. Dashboard Shows "No Data"

### Symptom
Dashboard displays `--` for all metrics and "No rendition data yet".

### Debugging Steps

#### Check Stats API
```bash
curl https://$API_ID.execute-api.$AWS_REGION.amazonaws.com/stats
```

Expected response:
```json
{
  "totalEvents": 0,
  "avgTTFF": 0,
  "rebufferCount": 0,
  "errorCount": 0,
  "renditionDistribution": {}
}
```

#### Check DynamoDB Items
```bash
aws dynamodb scan --table-name $TABLE_NAME --limit 10
```

If empty, beacons are not being stored. Check:
1. Player is sending beacons (Network tab in DevTools)
2. Beacon Lambda is processing them (CloudWatch Logs)
3. DynamoDB permissions are correct

#### Check Dashboard URLs
Verify `dashboard.html` has correct `STATS_URL`:
```bash
grep STATS_URL site/dashboard.html
# Should show your API Gateway URL
```

---

## 8. Video Playback Issues

### Symptom
- Video player loads but shows black screen
- Segments download slowly or fail

### Solutions

#### Check Segment Encoding
```bash
# Play a segment directly with ffplay
ffplay hls/v0/seg_000.ts
```

#### Verify Segment Duration
```bash
# Check segment length (should be ~4 seconds)
ffprobe -show_entries format=duration hls/v0/seg_000.ts
```

#### Check CloudFront Cache
```bash
# Test cache hit/miss
curl -I https://$CF_DOMAIN/hls/v0/seg_000.ts

# Look for: X-Cache: Hit from cloudfront
```

---

## 9. FFmpeg Encoding Errors

### Symptom
`encode.sh` fails with FFmpeg errors.

### Common Issues

#### Missing Input File
```
Error: Input file 'sample.mp4' not found!
```
**Fix:** Run `./generate-sample.sh` first.

#### FFmpeg Not Installed
```
command not found: ffmpeg
```
**Fix:** Install FFmpeg:
```bash
brew install ffmpeg
```

#### Codec Not Available
```
Unknown encoder 'libx264'
```
**Fix:** Install FFmpeg with libx264:
```bash
brew reinstall ffmpeg --with-libx264
```

---

## 10. High Costs / Unexpected Charges

### Cost Optimization Tips

1. **Use S3 Lifecycle Policies**
   ```bash
   # Delete old HLS segments after 7 days
   aws s3api put-bucket-lifecycle-configuration \
     --bucket $BUCKET_HLS \
     --lifecycle-configuration file://lifecycle.json
   ```

2. **Set DynamoDB TTL**
   - Beacons auto-delete after 7 days (already configured)

3. **Limit CloudFront Data Transfer**
   - Use CloudFront only for testing
   - Delete distributions when not in use

4. **Use Free Tier Resources**
   - Lambda: 1M requests/month free
   - DynamoDB: 25 GB storage free
   - CloudFront: 1 TB data transfer/month free (first year)

---

## Quick Diagnostic Commands

```bash
# 1. Test HLS manifest
curl -I https://$CF_DOMAIN/hls/master.m3u8

# 2. Test beacon API
curl -X POST https://$API_ID.execute-api.$AWS_REGION.amazonaws.com/beacon \
  -H "Content-Type: application/json" \
  -d '{"event":"test","timestamp":"2024-01-01T00:00:00Z","sessionId":"test-123"}'

# 3. Test stats API
curl https://$API_ID.execute-api.$AWS_REGION.amazonaws.com/stats

# 4. Check Lambda logs
aws logs tail /aws/lambda/qoe-beacon-handler --follow

# 5. Check DynamoDB items
aws dynamodb scan --table-name $TABLE_NAME --limit 5

# 6. Check CloudFront distribution status
aws cloudfront get-distribution --id $DIST_ID --query 'Distribution.Status'
```

---

## Getting Help

If issues persist:

1. **Check CloudWatch Logs**
   - Lambda execution logs
   - API Gateway access logs

2. **Enable Debug Mode**
   - Add `console.log` statements to Lambda functions
   - Redeploy and check logs

3. **Use AWS Console**
   - Visual debugging in CloudFront, S3, Lambda, DynamoDB consoles
   - Test Lambda functions directly in console

4. **Browser DevTools**
   - Network tab for HTTP requests/responses
   - Console for JavaScript errors
   - Application tab for sessionStorage inspection
