#!/bin/bash
set -e

echo "🚀 Hospital System - AWS Deployment Script"
echo "==========================================="

# Get AWS account and region
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1
ECR="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"

echo "📦 Account: $ACCOUNT"
echo "📦 Region: $REGION"

# Step 1: Login to ECR
echo ""
echo "🔐 Step 1: Login to ECR..."
aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $ECR

# Step 2: Build and push images
echo ""
echo "🏗️  Step 2: Building Docker images..."

echo "  → Building hospital-auth..."
docker build -f apps/auth-service/Dockerfile -t $ECR/hospital-auth:latest .

echo "  → Building hospital-core..."
docker build -f apps/hospital-core/Dockerfile -t $ECR/hospital-core:latest .

echo "  → Building hospital-notification (Lambda)..."
docker buildx build --platform linux/amd64 --output type=docker --provenance=false --sbom=false \
  -f apps/notification-service/Dockerfile.lambda \
  -t $ECR/hospital-notification:latest .

echo ""
echo "📤 Step 3: Pushing images to ECR..."
docker push $ECR/hospital-auth:latest
docker push $ECR/hospital-core:latest
docker push $ECR/hospital-notification:latest

# Step 4: Deploy CloudFormation
echo ""
echo "☁️  Step 4: Deploying CloudFormation stack..."
aws cloudformation deploy \
  --template-file infra/cloudformation.yml \
  --stack-name hospital-system \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides ImageTag=latest

# Wait for deployment
echo ""
echo "⏳ Step 5: Waiting for ECS service to stabilize..."
aws ecs wait services-stable \
  --cluster hospital-cluster \
  --services hospital-service

# Show outputs
echo ""
echo "✅ Deployment complete! Stack outputs:"
echo "========================================"
aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs" \
  --output table

echo ""
echo "🎉 Done! Your hospital system is now running on AWS."
echo ""
echo "Next steps:"
echo "1. Get ALB DNS: aws cloudformation describe-stacks --stack-name hospital-system --query 'Stacks[0].Outputs[?OutputKey==\`AlbDnsName\`].OutputValue' --output text"
echo "2. Test health: curl http://\$ALB_DNS/api/v1/auth/health"
echo "3. Run end-to-end test script"
