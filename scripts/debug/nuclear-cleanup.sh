#!/bin/bash
# ⚠️  NUCLEAR OPTION: Manual cleanup of all resources
# Use ONLY if CloudFormation is completely stuck for 3+ hours

echo "⚠️  NUCLEAR OPTION - Manual Resource Cleanup"
echo "============================================="
echo ""
echo "This script will MANUALLY DELETE all resources."
echo "Use ONLY if CloudFormation has been stuck for 3+ hours."
echo ""
read -p "Type 'NUCLEAR' to confirm: " confirm

if [ "$confirm" != "NUCLEAR" ]; then
  echo "❌ Aborted."
  exit 1
fi

echo ""
echo "🗑️  Starting manual cleanup..."
echo ""

# 1. Delete ECS Service (force)
echo "1️⃣  Deleting ECS Service..."
aws ecs update-service --cluster hospital-cluster --service hospital-service --desired-count 0 2>/dev/null || echo "  Already at 0"
sleep 5
aws ecs delete-service --cluster hospital-cluster --service hospital-service --force 2>/dev/null && echo "  ✅ Deleted" || echo "  ⚠️  Failed or doesn't exist"

# 2. Stop all tasks
echo "2️⃣  Stopping all ECS tasks..."
TASKS=$(aws ecs list-tasks --cluster hospital-cluster --query 'taskArns' --output text 2>/dev/null)
if [ -n "$TASKS" ]; then
  for task in $TASKS; do
    aws ecs stop-task --cluster hospital-cluster --task $task --reason "Manual cleanup" 2>/dev/null
  done
  echo "  ✅ Stopped $(echo $TASKS | wc -w) tasks"
else
  echo "  ℹ️  No tasks running"
fi

# 3. Wait for service to be deleted
echo "3️⃣  Waiting 30 seconds for ECS service cleanup..."
sleep 30

# 4. Delete ECS cluster (may fail if service still exists)
echo "4️⃣  Attempting to delete ECS cluster..."
aws ecs delete-cluster --cluster hospital-cluster 2>/dev/null && echo "  ✅ Deleted" || echo "  ⚠️  Failed - service may still exist"

# 5. Delete ALB Target Groups
echo "5️⃣  Deleting ALB Target Groups..."
TG_ARNS=$(aws elbv2 describe-target-groups --query 'TargetGroups[?contains(TargetGroupName, `hospital`)].TargetGroupArn' --output text 2>/dev/null)
if [ -n "$TG_ARNS" ]; then
  for tg in $TG_ARNS; do
    aws elbv2 delete-target-group --target-group-arn $tg 2>/dev/null && echo "  ✅ Deleted TG" || echo "  ⚠️  Failed"
  done
else
  echo "  ℹ️  No target groups found"
fi

# 6. Delete ALB
echo "6️⃣  Deleting Application Load Balancer..."
ALB_ARN=$(aws elbv2 describe-load-balancers --query 'LoadBalancers[?contains(LoadBalancerName, `hospital`)].LoadBalancerArn' --output text 2>/dev/null)
if [ -n "$ALB_ARN" ]; then
  aws elbv2 delete-load-balancer --load-balancer-arn $ALB_ARN 2>/dev/null && echo "  ✅ Deleted" || echo "  ⚠️  Failed"
else
  echo "  ℹ️  No ALB found"
fi

# 7. Delete Security Groups (after ALB is deleted)
echo "7️⃣  Waiting 60 seconds for ALB deletion to propagate..."
sleep 60

echo "8️⃣  Deleting Security Groups..."
SG_IDS=$(aws ec2 describe-security-groups --filters "Name=group-name,Values=*hospital*" --query 'SecurityGroups[].GroupId' --output text 2>/dev/null)
if [ -n "$SG_IDS" ]; then
  for sg in $SG_IDS; do
    aws ec2 delete-security-group --group-id $sg 2>/dev/null && echo "  ✅ Deleted SG $sg" || echo "  ⚠️  Failed - may have dependencies"
  done
else
  echo "  ℹ️  No security groups found"
fi

# 8. Now try to delete CloudFormation stack
echo "9️⃣  Attempting to delete CloudFormation stack..."
aws cloudformation delete-stack --stack-name hospital-system 2>&1

echo ""
echo "============================================="
echo "Manual cleanup attempted."
echo ""
echo "Check stack status with:"
echo "  aws cloudformation describe-stacks --stack-name hospital-system"
echo ""
echo "If still stuck, you may need to:"
echo "  1. Delete VPC manually (check for ENIs first)"
echo "  2. Contact AWS Support"
