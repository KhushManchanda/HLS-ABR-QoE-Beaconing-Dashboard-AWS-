# AWS Deployment Guide

Complete step-by-step instructions for deploying the HLS ABR streaming pipeline on AWS.

## Prerequisites

- AWS CLI installed and configured (`aws configure`)
- AWS account with appropriate permissions
- FFmpeg installed locally
- A video file to encode (or use the generated sample)

## Region Selection

For this guide, we'll use `us-east-1`. You can change this throughout if needed.

```bash
export AWS_REGION=us-east-1
export BUCKET_HLS=your-unique-hls-bucket-name
export BUCKET_SITE=your-unique-site-bucket-name
export TABLE_NAME=qoe-beacons
```

---

## Step 1: Create S3 Buckets

### Create HLS Content Bucket

```bash
aws s3 mb s3://$BUCKET_HLS --region $AWS_REGION
```

### Create Static Site Bucket

```bash
aws s3 mb s3://$BUCKET_SITE --region $AWS_REGION
```

---

## Step 2: Encode and Upload HLS Content

### Generate Sample Video (optional)

```bash
cd encoder
./generate-sample.sh
```

### Encode to HLS ABR

```bash
./encode.sh sample.mp4
```

This creates:
```
hls/
├── master.m3u8
├── v0/
│   ├── prog_index.m3u8
│   └── seg_*.ts
├── v1/
│   ├── prog_index.m3u8
│   └── seg_*.ts
└── v2/
    ├── prog_index.m3u8
    └── seg_*.ts
```

### Upload HLS Content with Correct MIME Types

**CRITICAL**: Set proper Content-Type for .m3u8 and .ts files

```bash
# Upload .m3u8 files with correct MIME type
find hls -name "*.m3u8" -type f | while read file; do
  aws s3 cp "$file" "s3://$BUCKET_HLS/$file" \
    --content-type "application/vnd.apple.mpegurl" \
    --cache-control "max-age=3600"
done

# Upload .ts segments with correct MIME type
find hls -name "*.ts" -type f | while read file; do
  aws s3 cp "$file" "s3://$BUCKET_HLS/$file" \
    --content-type "video/mp2t" \
    --cache-control "max-age=86400"
done
```

---

## Step 3: Create DynamoDB Table

```bash
aws dynamodb create-table \
  --table-name $TABLE_NAME \
  --attribute-definitions \
      AttributeName=id,AttributeType=S \
      AttributeName=timestamp,AttributeType=S \
  --key-schema \
      AttributeName=id,KeyType=HASH \
  --global-secondary-indexes \
    "[{\"IndexName\":\"timestamp-index\",\"KeySchema\":[{\"AttributeName\":\"timestamp\",\"KeyType\":\"HASH\"}],\"Projection\":{\"ProjectionType\":\"ALL\"},\"ProvisionedThroughput\":{\"ReadCapacityUnits\":1,\"WriteCapacityUnits\":1}}]" \
  --provisioned-throughput ReadCapacityUnits=1,WriteCapacityUnits=1 \
  --region $AWS_REGION
```

Wait for table to become active:
```bash
aws dynamodb wait table-exists --table-name $TABLE_NAME --region $AWS_REGION
```

---

## Step 4: Create Lambda Execution Role

Create IAM role for Lambda:

```bash
cat > lambda-trust-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

aws iam create-role \
  --role-name qoe-lambda-role \
  --assume-role-policy-document file://lambda-trust-policy.json
```

Attach policies:

```bash
# CloudWatch Logs
aws iam attach-role-policy \
  --role-name qoe-lambda-role \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

# DynamoDB access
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

Get role ARN (you'll need this):
```bash
ROLE_ARN=$(aws iam get-role --role-name qoe-lambda-role --query 'Role.Arn' --output text)
echo "Role ARN: $ROLE_ARN"
```

---

## Step 5: Deploy Lambda Functions

### Install Dependencies

```bash
cd ../lambda
npm install
```

### Package Beacon Handler

```bash
zip -r beacon-handler.zip beacon-handler.js node_modules/
```

### Deploy Beacon Handler

```bash
aws lambda create-function \
  --function-name qoe-beacon-handler \
  --runtime nodejs18.x \
  --role $ROLE_ARN \
  --handler beacon-handler.handler \
  --zip-file fileb://beacon-handler.zip \
  --timeout 10 \
  --memory-size 256 \
  --environment "Variables={TABLE_NAME=$TABLE_NAME}" \
  --region $AWS_REGION
```

### Package Stats Handler

```bash
zip -r stats-handler.zip stats-handler.js node_modules/
```

### Deploy Stats Handler

```bash
aws lambda create-function \
  --function-name qoe-stats-handler \
  --runtime nodejs18.x \
  --role $ROLE_ARN \
  --handler stats-handler.handler \
  --zip-file fileb://stats-handler.zip \
  --timeout 10 \
  --memory-size 256 \
  --environment "Variables={TABLE_NAME=$TABLE_NAME}" \
  --region $AWS_REGION
```

---

## Step 6: Create API Gateway

### Create HTTP API

```bash
API_ID=$(aws apigatewayv2 create-api \
  --name qoe-api \
  --protocol-type HTTP \
  --cors-configuration AllowOrigins="*",AllowMethods="GET,POST,OPTIONS",AllowHeaders="Content-Type" \
  --region $AWS_REGION \
  --query 'ApiId' \
  --output text)

echo "API ID: $API_ID"
```

### Get Lambda ARNs

```bash
BEACON_ARN=$(aws lambda get-function --function-name qoe-beacon-handler --query 'Configuration.FunctionArn' --output text)
STATS_ARN=$(aws lambda get-function --function-name qoe-stats-handler --query 'Configuration.FunctionArn' --output text)
```

### Create Lambda Integrations

```bash
# Beacon integration
BEACON_INTEGRATION_ID=$(aws apigatewayv2 create-integration \
  --api-id $API_ID \
  --integration-type AWS_PROXY \
  --integration-uri $BEACON_ARN \
  --payload-format-version 2.0 \
  --region $AWS_REGION \
  --query 'IntegrationId' \
  --output text)

# Stats integration
STATS_INTEGRATION_ID=$(aws apigatewayv2 create-integration \
  --api-id $API_ID \
  --integration-type AWS_PROXY \
  --integration-uri $STATS_ARN \
  --payload-format-version 2.0 \
  --region $AWS_REGION \
  --query 'IntegrationId' \
  --output text)
```

### Create Routes

```bash
# POST /beacon
aws apigatewayv2 create-route \
  --api-id $API_ID \
  --route-key "POST /beacon" \
  --target "integrations/$BEACON_INTEGRATION_ID" \
  --region $AWS_REGION

# GET /stats
aws apigatewayv2 create-route \
  --api-id $API_ID \
  --route-key "GET /stats" \
  --target "integrations/$STATS_INTEGRATION_ID" \
  --region $AWS_REGION
```

### Create Default Stage

```bash
aws apigatewayv2 create-stage \
  --api-id $API_ID \
  --stage-name '$default' \
  --auto-deploy \
  --region $AWS_REGION
```

### Grant API Gateway Permission to Invoke Lambda

```bash
# Beacon handler
aws lambda add-permission \
  --function-name qoe-beacon-handler \
  --statement-id apigateway-invoke \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:$AWS_REGION:*:$API_ID/*/*/beacon" \
  --region $AWS_REGION

# Stats handler
aws lambda add-permission \
  --function-name qoe-stats-handler \
  --statement-id apigateway-invoke \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:$AWS_REGION:*:$API_ID/*/*/stats" \
  --region $AWS_REGION
```

### Get API Gateway URL

```bash
API_URL="https://$API_ID.execute-api.$AWS_REGION.amazonaws.com"
echo "API Gateway URL: $API_URL"
```

---

## Step 7: Create CloudFront Distribution

### Create Origin Access Control for HLS

```bash
HLS_OAC_ID=$(aws cloudfront create-origin-access-control \
  --origin-access-control-config \
    "Name=hls-oac,Description=OAC for HLS bucket,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3" \
  --query 'OriginAccessControl.Id' \
  --output text)

echo "HLS OAC ID: $HLS_OAC_ID"
```

### Create CloudFront Distribution

Create distribution config:

```bash
cat > cf-distribution.json <<EOF
{
  "CallerReference": "hls-$(date +%s)",
  "Comment": "HLS ABR Distribution",
  "Enabled": true,
  "Origins": {
    "Quantity": 1,
    "Items": [
      {
        "Id": "hls-origin",
        "DomainName": "$BUCKET_HLS.s3.$AWS_REGION.amazonaws.com",
        "OriginAccessControlId": "$HLS_OAC_ID",
        "S3OriginConfig": {
          "OriginAccessIdentity": ""
        }
      }
    ]
  },
  "DefaultCacheBehavior": {
    "TargetOriginId": "hls-origin",
    "ViewerProtocolPolicy": "redirect-to-https",
    "AllowedMethods": {
      "Quantity": 2,
      "Items": ["GET", "HEAD"],
      "CachedMethods": {
        "Quantity": 2,
        "Items": ["GET", "HEAD"]
      }
    },
    "Compress": true,
    "ForwardedValues": {
      "QueryString": false,
      "Cookies": {
        "Forward": "none"
      }
    },
    "MinTTL": 0,
    "DefaultTTL": 3600,
    "MaxTTL": 86400
  }
}
EOF

DIST_ID=$(aws cloudfront create-distribution \
  --distribution-config file://cf-distribution.json \
  --query 'Distribution.Id' \
  --output text)

echo "Distribution ID: $DIST_ID"
```

### Update S3 Bucket Policy for CloudFront OAC

Get AWS account ID:
```bash
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
```

Create bucket policy:

```bash
cat > hls-bucket-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "cloudfront.amazonaws.com"
      },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::$BUCKET_HLS/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::$ACCOUNT_ID:distribution/$DIST_ID"
        }
      }
    }
  ]
}
EOF

aws s3api put-bucket-policy \
  --bucket $BUCKET_HLS \
  --policy file://hls-bucket-policy.json
```

### Get CloudFront Domain

```bash
CF_DOMAIN=$(aws cloudfront get-distribution --id $DIST_ID --query 'Distribution.DomainName' --output text)
echo "CloudFront Domain: $CF_DOMAIN"
echo "HLS Master Manifest: https://$CF_DOMAIN/hls/master.m3u8"
```

**Note:** CloudFront distribution takes 10-15 minutes to deploy. Check status:
```bash
aws cloudfront wait distribution-deployed --id $DIST_ID
```

---

## Step 8: Create CloudFront for Static Site

### Create OAC for Site

```bash
SITE_OAC_ID=$(aws cloudfront create-origin-access-control \
  --origin-access-control-config \
    "Name=site-oac,Description=OAC for site bucket,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3" \
  --query 'OriginAccessControl.Id' \
  --output text)
```

### Create Site Distribution

```bash
cat > cf-site-distribution.json <<EOF
{
  "CallerReference": "site-$(date +%s)",
  "Comment": "Player and Dashboard Distribution",
  "Enabled": true,
  "DefaultRootObject": "player.html",
  "Origins": {
    "Quantity": 1,
    "Items": [
      {
        "Id": "site-origin",
        "DomainName": "$BUCKET_SITE.s3.$AWS_REGION.amazonaws.com",
        "OriginAccessControlId": "$SITE_OAC_ID",
        "S3OriginConfig": {
          "OriginAccessIdentity": ""
        }
      }
    ]
  },
  "DefaultCacheBehavior": {
    "TargetOriginId": "site-origin",
    "ViewerProtocolPolicy": "redirect-to-https",
    "AllowedMethods": {
      "Quantity": 2,
      "Items": ["GET", "HEAD"],
      "CachedMethods": {
        "Quantity": 2,
        "Items": ["GET", "HEAD"]
      }
    },
    "Compress": true,
    "ForwardedValues": {
      "QueryString": false,
      "Cookies": {
        "Forward": "none"
      }
    },
    "MinTTL": 0,
    "DefaultTTL": 300,
    "MaxTTL": 3600
  }
}
EOF

SITE_DIST_ID=$(aws cloudfront create-distribution \
  --distribution-config file://cf-site-distribution.json \
  --query 'Distribution.Id' \
  --output text)
```

### Update Site Bucket Policy

```bash
cat > site-bucket-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "cloudfront.amazonaws.com"
      },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::$BUCKET_SITE/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::$ACCOUNT_ID:distribution/$SITE_DIST_ID"
        }
      }
    }
  ]
}
EOF

aws s3api put-bucket-policy \
  --bucket $BUCKET_SITE \
  --policy file://site-bucket-policy.json
```

### Get Site Domain

```bash
SITE_CF_DOMAIN=$(aws cloudfront get-distribution --id $SITE_DIST_ID --query 'Distribution.DomainName' --output text)
echo "Site CloudFront Domain: $SITE_CF_DOMAIN"
```

---

## Step 9: Update and Upload Site Files

### Update player.html

Edit `site/player.html` and replace:
```javascript
const HLS_URL = 'https://$CF_DOMAIN/hls/master.m3u8';
const BEACON_URL = '$API_URL/beacon';
```

### Update dashboard.html

Edit `site/dashboard.html` and replace:
```javascript
const STATS_URL = '$API_URL/stats';
```

**Or use sed (macOS):**

```bash
cd ../site

# Update player.html
sed -i '' "s|REPLACE_WITH_CLOUDFRONT_URL|https://$CF_DOMAIN|g" player.html
sed -i '' "s|REPLACE_WITH_API_GATEWAY_URL|$API_URL|g" player.html

# Update dashboard.html
sed -i '' "s|REPLACE_WITH_API_GATEWAY_URL|$API_URL|g" dashboard.html
```

### Upload Site Files

```bash
aws s3 cp player.html s3://$BUCKET_SITE/ --content-type "text/html"
aws s3 cp dashboard.html s3://$BUCKET_SITE/ --content-type "text/html"
```

---

## Step 10: Test the Pipeline

### Wait for CloudFront Deployments

```bash
echo "Waiting for CloudFront distributions to deploy (this takes 10-15 minutes)..."
aws cloudfront wait distribution-deployed --id $DIST_ID
aws cloudfront wait distribution-deployed --id $SITE_DIST_ID
echo "✅ Distributions deployed!"
```

### Access Your Application

**Player:**
```
https://$SITE_CF_DOMAIN/player.html
```

**Dashboard:**
```
https://$SITE_CF_DOMAIN/dashboard.html
```

### Test Beaconing

1. Open player.html
2. Click play
3. Open browser DevTools Network tab
4. Filter for "beacon" - you should see POST requests
5. Open dashboard.html
6. Verify metrics are displayed

---

## Summary of URLs

Save these for reference:

```bash
echo "
=== DEPLOYMENT COMPLETE ===

HLS Master Manifest:
https://$CF_DOMAIN/hls/master.m3u8

Player:
https://$SITE_CF_DOMAIN/player.html

Dashboard:
https://$SITE_CF_DOMAIN/dashboard.html

API Gateway:
$API_URL

DynamoDB Table:
$TABLE_NAME
"
```

---

## Cleanup (when done testing)

```bash
# Delete CloudFront distributions (disable first, then delete after deployed)
aws cloudfront delete-distribution --id $DIST_ID
aws cloudfront delete-distribution --id $SITE_DIST_ID

# Empty and delete S3 buckets
aws s3 rm s3://$BUCKET_HLS --recursive
aws s3 rb s3://$BUCKET_HLS
aws s3 rm s3://$BUCKET_SITE --recursive
aws s3 rb s3://$BUCKET_SITE

# Delete Lambda functions
aws lambda delete-function --function-name qoe-beacon-handler
aws lambda delete-function --function-name qoe-stats-handler

# Delete IAM role
aws iam delete-role-policy --role-name qoe-lambda-role --policy-name DynamoDBAccess
aws iam detach-role-policy --role-name qoe-lambda-role --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
aws iam delete-role --role-name qoe-lambda-role

# Delete DynamoDB table
aws dynamodb delete-table --table-name $TABLE_NAME

# Delete API Gateway
aws apigatewayv2 delete-api --api-id $API_ID
```
