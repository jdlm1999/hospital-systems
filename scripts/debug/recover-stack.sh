#!/bin/bash
set -e

echo "🔧 Hospital System - Stack Recovery Script"
echo "==========================================="
echo ""
echo "Use this script when CloudFormation stack is stuck in:"
echo "  - UPDATE_ROLLBACK_IN_PROGRESS"
echo "  - UPDATE_IN_PROGRESS (for 20+ minutes)"
echo "  - UPDATE_ROLLBACK_FAILED"
echo ""

STACK_NAME="hospital-system"

# Check current stack status
echo "📊 Checking current stack status..."
STACK_STATUS=$(aws cloudformation describe-stacks \
  --stack-name $STACK_NAME \
  --query 'Stacks[0].StackStatus' \
  --output text 2>/dev/null || echo "DOES_NOT_EXIST")

echo "Current status: $STACK_STATUS"
echo ""

if [ "$STACK_STATUS" == "DOES_NOT_EXIST" ]; then
  echo "✅ Stack does not exist. You can deploy normally."
  exit 0
fi

if [[ "$STACK_STATUS" == *"ROLLBACK"* ]]; then
  echo "⚠️  Stack is in rollback state."
  echo ""
  echo "Options:"
  echo "  1) Wait for rollback to complete (can take 30-60 min)"
  echo "  2) Force cleanup of ECS service and retry"
  echo "  3) Delete stack completely and redeploy"
  echo ""
  read -p "Choose option (1/2/3): " choice

  case $choice in
    1)
      echo ""
      echo "⏳ Waiting for rollback to complete..."
      echo "   This can take 30-60 minutes. Press Ctrl+C to cancel."
      aws cloudformation wait stack-rollback-complete --stack-name $STACK_NAME
      echo "✅ Rollback complete!"
      ;;
    2)
      echo ""
      echo "🔧 Option 2: Force ECS service cleanup..."
      echo ""
      
      # Check if ECS service has multiple deployments
      echo "Checking ECS service deployments..."
      DEPLOYMENTS=$(aws ecs describe-services \
        --cluster hospital-cluster \
        --services hospital-service \
        --query 'services[0].deployments | length(@)' \
        --output text 2>/dev/null || echo "0")
      
      echo "Current deployments: $DEPLOYMENTS"
      
      if [ "$DEPLOYMENTS" -gt 1 ]; then
        echo ""
        echo "⚠️  Multiple deployments detected (this blocks rollback)"
        echo "Forcing new deployment to clean up..."
        
        aws ecs update-service \
          --cluster hospital-cluster \
          --service hospital-service \
          --force-new-deployment
        
        echo "✅ Force deployment initiated"
        echo "⏳ Waiting 60 seconds for stabilization..."
        sleep 60
      fi
      
      echo ""
      echo "⏳ Waiting for rollback to complete..."
      aws cloudformation wait stack-rollback-complete --stack-name $STACK_NAME
      echo "✅ Rollback complete!"
      ;;
    3)
      echo ""
      echo "⚠️  Option 3: DELETE AND REDEPLOY"
      echo "==============================================="
      echo "This will:"
      echo "  • Delete the entire CloudFormation stack"
      echo "  • Remove all resources (ALB, ECS, VPC, etc.)"
      echo "  • Keep ECR repositories and images"
      echo "  • ⚠️  LOSE ALL DATA in PostgreSQL and Redis"
      echo ""
      read -p "Are you sure? Type 'DELETE' to confirm: " confirm
      
      if [ "$confirm" != "DELETE" ]; then
        echo "❌ Aborted."
        exit 1
      fi
      
      echo ""
      echo "🗑️  Deleting stack..."
      aws cloudformation delete-stack --stack-name $STACK_NAME
      
      echo "⏳ Waiting for deletion to complete (5-10 minutes)..."
      aws cloudformation wait stack-delete-complete --stack-name $STACK_NAME
      
      echo ""
      echo "✅ Stack deleted successfully!"
      echo ""
      echo "Next steps:"
      echo "  1. Run: ./scripts/deploy-aws.sh"
      echo "  2. Wait for deployment (15-20 minutes)"
      ;;
    *)
      echo "❌ Invalid option"
      exit 1
      ;;
  esac
  
elif [[ "$STACK_STATUS" == *"IN_PROGRESS"* ]]; then
  echo "⚠️  Stack is currently in progress state."
  echo ""
  echo "How long has it been stuck?"
  echo "  • < 15 minutes: Normal, wait"
  echo "  • 15-30 minutes: Check ECS service events"
  echo "  • > 30 minutes: Likely stuck, consider force cleanup"
  echo ""
  
  # Show ECS service events
  echo "📋 Recent ECS service events:"
  aws ecs describe-services \
    --cluster hospital-cluster \
    --services hospital-service \
    --query 'services[0].events[:5].{Time:createdAt,Message:message}' \
    --output table 2>/dev/null || echo "Unable to fetch ECS events"
  
  echo ""
  read -p "Force stop current task and retry? (y/n): " force
  
  if [ "$force" == "y" ]; then
    echo ""
    echo "🛑 Stopping current ECS task..."
    
    TASK_ARN=$(aws ecs list-tasks \
      --cluster hospital-cluster \
      --service-name hospital-service \
      --query 'taskArns[0]' \
      --output text 2>/dev/null)
    
    if [ "$TASK_ARN" != "None" ] && [ -n "$TASK_ARN" ]; then
      aws ecs stop-task \
        --cluster hospital-cluster \
        --task $TASK_ARN \
        --reason "Manual recovery - force deployment"
      
      echo "✅ Task stopped. CloudFormation should resume in 1-2 minutes."
      echo "⏳ Monitoring stack status..."
      sleep 30
      
      aws cloudformation describe-stacks \
        --stack-name $STACK_NAME \
        --query 'Stacks[0].StackStatus' \
        --output text
    else
      echo "ℹ️  No running tasks found"
    fi
  fi
  
elif [[ "$STACK_STATUS" == *"COMPLETE"* ]]; then
  echo "✅ Stack is in a stable state: $STACK_STATUS"
  echo ""
  echo "If you want to redeploy:"
  echo "  ./scripts/deploy-aws.sh"
  
else
  echo "⚠️  Unknown stack status: $STACK_STATUS"
  echo ""
  echo "Manual investigation required."
  echo "Check CloudFormation console or run:"
  echo "  aws cloudformation describe-stack-events --stack-name $STACK_NAME --max-items 20"
fi

echo ""
echo "Done."
