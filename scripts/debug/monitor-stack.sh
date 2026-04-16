#!/bin/bash
# Monitor CloudFormation stack status cada 2 minutos

echo "🔍 Monitoring CloudFormation Stack Status"
echo "=========================================="
echo "Press Ctrl+C to stop"
echo ""

while true; do
  TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
  STATUS=$(aws cloudformation describe-stacks --stack-name hospital-system --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "ERROR")
  
  echo "[$TIMESTAMP] Stack Status: $STATUS"
  
  # Check if status changed to something actionable
  if [[ "$STATUS" == "UPDATE_ROLLBACK_COMPLETE" ]]; then
    echo ""
    echo "✅ Rollback completed! You can now delete the stack."
    echo "Run: aws cloudformation delete-stack --stack-name hospital-system"
    break
  elif [[ "$STATUS" == "UPDATE_ROLLBACK_FAILED" ]]; then
    echo ""
    echo "❌ Rollback failed! Stack is now deletable."
    echo "Run: aws cloudformation delete-stack --stack-name hospital-system"
    break
  elif [[ "$STATUS" == "UPDATE_COMPLETE" ]]; then
    echo ""
    echo "✅ Stack updated successfully (unexpected but good)."
    break
  elif [[ "$STATUS" != "UPDATE_ROLLBACK_IN_PROGRESS" ]]; then
    echo ""
    echo "⚠️  Status changed to: $STATUS"
  fi
  
  sleep 120  # Check every 2 minutes
done
