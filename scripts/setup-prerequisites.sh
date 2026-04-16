#!/bin/bash
set -e

echo "🔧 Hospital System - AWS Prerequisites Setup"
echo "============================================="
echo ""
echo "This script will set up the necessary AWS resources before deploying CloudFormation."
echo "Run this ONCE before your first deployment."
echo ""

# Get AWS account
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1

echo "📦 Account: $ACCOUNT"
echo "📦 Region: $REGION"
echo ""

# Step 1: Create ECR repositories
echo "📦 Step 1: Creating ECR repositories..."
echo ""

for repo in hospital-auth hospital-core hospital-notification; do
  echo "  → Creating $repo..."
  aws ecr create-repository \
    --repository-name $repo \
    --region $REGION \
    --image-scanning-configuration scanOnPush=true \
    --encryption-configuration encryptionType=AES256 \
    2>/dev/null && echo "    ✅ Created $repo" || echo "    ℹ️  $repo already exists"
done

# Step 2: Configure lifecycle policies
echo ""
echo "🔄 Step 2: Configuring ECR lifecycle policies (keep last 10 images)..."
echo ""

LIFECYCLE_POLICY='{
  "rules": [{
    "rulePriority": 1,
    "description": "Keep last 10 images",
    "selection": {
      "tagStatus": "any",
      "countType": "imageCountMoreThan",
      "countNumber": 10
    },
    "action": {
      "type": "expire"
    }
  }]
}'

for repo in hospital-auth hospital-core hospital-notification; do
  echo "  → Setting policy for $repo..."
  aws ecr put-lifecycle-policy \
    --repository-name $repo \
    --region $REGION \
    --lifecycle-policy-text "$LIFECYCLE_POLICY" \
    >/dev/null && echo "    ✅ Policy set for $repo"
done

# Step 3: Instructions for IAM policy
echo ""
echo "👤 Step 3: IAM Deployment User Setup"
echo "======================================"
echo ""
echo "You need to create an IAM user with deployment permissions."
echo ""
echo "Option A - Create new user:"
echo "  1. User name: cloudformation-deploy-user"
echo "  2. Run the following commands:"
echo ""
echo "     aws iam create-user --user-name cloudformation-deploy-user"
echo ""
echo "     aws iam create-policy \\"
echo "       --policy-name CloudFormationDeploymentPolicy \\"
echo "       --policy-document file://infra/cloudformation-deployment-policy.json"
echo ""
echo "     aws iam attach-user-policy \\"
echo "       --user-name cloudformation-deploy-user \\"
echo "       --policy-arn arn:aws:iam::$ACCOUNT:policy/CloudFormationDeploymentPolicy"
echo ""
echo "     aws iam create-access-key --user-name cloudformation-deploy-user"
echo ""
echo "Option B - Use existing user:"
echo "  1. Attach the policy from infra/cloudformation-deployment-policy.json"
echo "  2. Configure AWS CLI: aws configure"
echo ""
echo ""
echo "✅ Prerequisites setup complete!"
echo ""
echo "Next steps:"
echo "  1. Ensure your IAM user has the deployment policy attached"
echo "  2. Run: ./scripts/deploy-aws.sh"
