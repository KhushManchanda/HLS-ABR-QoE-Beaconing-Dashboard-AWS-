# AWS CLI Configuration Guide

Complete step-by-step guide to set up AWS CLI for the HLS streaming project.

---

## Step 1: Check if AWS CLI is Installed

```bash
aws --version
```

**Expected output:** `aws-cli/2.x.x` or similar

If not installed, install via Homebrew:
```bash
brew install awscli
```

---

## Step 2: Create an AWS Account (if needed)

1. Go to https://aws.amazon.com
2. Click "Create an AWS Account"
3. Follow the signup process (requires credit card, but Free Tier is available)
4. Verify your email and phone number

---

## Step 3: Create IAM User with Access Keys

### Why IAM User (not root)?
**Best practice:** Never use root account credentials for CLI access.

### Create IAM User:

1. **Sign in to AWS Console:** https://console.aws.amazon.com
2. **Navigate to IAM:**
   - Search for "IAM" in the top search bar
   - Click "IAM" (Identity and Access Management)

3. **Create User:**
   - Click "Users" in left sidebar
   - Click "Create user"
   - **User name:** `hls-streaming-dev`
   - Click "Next"

4. **Set Permissions:**
   - Select "Attach policies directly"
   - Search and check these policies:
     - ✅ `AmazonS3FullAccess`
     - ✅ `CloudFrontFullAccess`
     - ✅ `AmazonDynamoDBFullAccess`
     - ✅ `AWSLambda_FullAccess`
     - ✅ `AmazonAPIGatewayAdministrator`
     - ✅ `IAMFullAccess` (needed to create roles)
   - Click "Next"
   - Click "Create user"

5. **Create Access Key:**
   - Click on the user you just created (`hls-streaming-dev`)
   - Go to "Security credentials" tab
   - Scroll to "Access keys" section
   - Click "Create access key"
   - Select use case: "Command Line Interface (CLI)"
   - Check "I understand the above recommendation"
   - Click "Next"
   - Add description tag: "HLS Streaming Project"
   - Click "Create access key"
   - **IMPORTANT:** Copy both:
     - **Access key ID** (starts with `AKIA...`)
     - **Secret access key** (long random string, only shown once!)
   - Click "Download .csv file" for backup
   - Click "Done"

---

## Step 4: Run `aws configure`

Open terminal and run:

```bash
aws configure
```

You'll be prompted for 4 values:

### 1. AWS Access Key ID
```
AWS Access Key ID [None]: AKIAIOSFODNN7EXAMPLE
```
**Paste your Access Key ID** (from Step 3)

### 2. AWS Secret Access Key
```
AWS Secret Access Key [None]: wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
```
**Paste your Secret Access Key** (from Step 3)

### 3. Default region name
```
Default region name [None]: us-east-1
```
**Type:** `us-east-1`

**Why?** Best for this project:
- Lowest latency for most US users
- All AWS services available
- Simplest for learning

### 4. Default output format
```
Default output format [None]: json
```
**Type:** `json`

**Why?** Easiest to read and parse programmatically.

---

## Step 5: Verify Configuration

### Test 1: Check Identity
```bash
aws sts get-caller-identity
```

**Expected output:**
```json
{
    "UserId": "AIDAI...",
    "Account": "123456789012",
    "Arn": "arn:aws:iam::123456789012:user/hls-streaming-dev"
}
```

✅ **Success!** You're authenticated.

### Test 2: List S3 Buckets
```bash
aws s3 ls
```

Should return empty list (no buckets yet) or existing buckets without error.

### Test 3: Check Region
```bash
aws configure get region
```

Should output: `us-east-1`

---

## Step 6: (Optional) View Your Configuration

Configuration files are stored at:

```bash
# Credentials (Access Keys)
cat ~/.aws/credentials

# Config (Region, Output Format)
cat ~/.aws/config
```

**Example `~/.aws/credentials`:**
```ini
[default]
aws_access_key_id = AKIAIOSFODNN7EXAMPLE
aws_secret_access_key = wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
```

**Example `~/.aws/config`:**
```ini
[default]
region = us-east-1
output = json
```

---

## Step 7: Set Environment Variables for Project

In your project directory, set these for easier deployment:

```bash
cd "/Users/khushmanchanda/Desktop/HLS ABR + QoE Beaconing Dashboard (AWS)"

# Set project-specific variables
export AWS_REGION=us-east-1
export BUCKET_HLS=khush-hls-streaming-$(date +%s)
export BUCKET_SITE=khush-site-$(date +%s)
export TABLE_NAME=qoe-beacons

# Print for reference
echo "HLS Bucket: $BUCKET_HLS"
echo "Site Bucket: $BUCKET_SITE"
```

**Note:** The `$(date +%s)` adds a timestamp to make bucket names globally unique.

---

## Troubleshooting

### Error: "Unable to locate credentials"

**Fix:** Re-run `aws configure` and enter your keys.

### Error: "Access Denied" when testing

**Fix:** Ensure your IAM user has the correct policies attached (see Step 3.4).

### Error: "Invalid security token"

**Fix:** Your access key might be deactivated. Create a new one in IAM Console.

### Error: "Region not specified"

**Fix:**
```bash
export AWS_DEFAULT_REGION=us-east-1
aws configure set region us-east-1
```

---

## Security Best Practices

1. **Never commit credentials to Git:**
   - Already in `.gitignore`: `~/.aws/`
   - Never hardcode keys in code

2. **Rotate access keys periodically:**
   - Create new key every 90 days
   - Delete old key after migrating

3. **Use MFA (Multi-Factor Authentication):**
   - Not required for this project, but recommended for production

4. **Limit permissions:**
   - The policies we selected are sufficient for this project
   - For production, use more granular permissions

---

## You're Ready!

✅ AWS CLI configured  
✅ Credentials verified  
✅ Region set to `us-east-1`  
✅ Environment variables ready  

**Next Step:** Follow `infra/aws-setup.md` starting from **Step 1: Create S3 Buckets**

---

## Quick Reference Commands

```bash
# Test authentication
aws sts get-caller-identity

# List all S3 buckets
aws s3 ls

# Get current region
aws configure get region

# Reconfigure
aws configure

# View credentials
cat ~/.aws/credentials

# View config
cat ~/.aws/config
```

---

## Cost Warning ⚠️

With Free Tier:
- First 12 months: Most services free within limits
- S3: 5 GB free
- CloudFront: 1 TB data transfer free (first year)
- Lambda: 1M requests/month free (always)
- DynamoDB: 25 GB storage free (always)

**This project should cost $0-5/month** if you stay within Free Tier limits.

To avoid charges:
- Delete resources when done testing (see cleanup section in `aws-setup.md`)
- Set up billing alerts in AWS Console (recommended)

---

**Questions?** Check the troubleshooting section or ask!
