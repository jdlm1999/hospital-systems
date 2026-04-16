#!/bin/bash

# Limpieza manual de stack bloqueado en ROLLBACK_FAILED
# Específicamente para el problema de VPCGatewayAttachment y ECS Service

set -e

echo "════════════════════════════════════════════════"
echo "  🚨 Limpieza de Stack en ROLLBACK_FAILED"
echo "════════════════════════════════════════════════"
echo ""

# 1. Forzar eliminación del ECS service
echo "1️⃣  Eliminando ECS Service bloqueado..."
aws ecs update-service \
  --cluster hospital-cluster \
  --service hospital-service \
  --desired-count 0 \
  --force-new-deployment \
  2>/dev/null && echo "   ✅ Desired count = 0" || echo "   ⚠️  Service no existe o ya en 0"

sleep 3

# 2. Detener todas las tareas running
echo ""
echo "2️⃣  Deteniendo tareas ECS..."
TASKS=$(aws ecs list-tasks --cluster hospital-cluster --output text --query 'taskArns' 2>/dev/null || echo "")
if [ -n "$TASKS" ]; then
  for task in $TASKS; do
    echo "   Deteniendo task: $task"
    aws ecs stop-task --cluster hospital-cluster --task $task 2>/dev/null || true
  done
  sleep 5
  echo "   ✅ Tareas detenidas"
else
  echo "   ✅ No hay tareas running"
fi

# 3. Eliminar el service completamente
echo ""
echo "3️⃣  Eliminando el service..."
aws ecs delete-service \
  --cluster hospital-cluster \
  --service hospital-service \
  --force \
  2>/dev/null && echo "   ✅ Service eliminado" || echo "   ⚠️  Service no existe o ya eliminado"

sleep 5

# 4. Verificar ENIs bloqueando el VPC
echo ""
echo "4️⃣  Buscando ENIs que bloquean el VPC..."
VPC_ID=$(aws ec2 describe-vpcs --filters "Name=tag:Name,Values=*hospital*" --query 'Vpcs[0].VpcId' --output text 2>/dev/null || echo "")
if [ "$VPC_ID" != "" ] && [ "$VPC_ID" != "None" ]; then
  echo "   VPC encontrado: $VPC_ID"
  ENIS=$(aws ec2 describe-network-interfaces --filters "Name=vpc-id,Values=$VPC_ID" --query 'NetworkInterfaces[].NetworkInterfaceId' --output text 2>/dev/null || echo "")
  if [ -n "$ENIS" ]; then
    echo "   ⚠️  ENIs encontrados:"
    for eni in $ENIS; do
      echo "      - $eni"
      ENI_STATUS=$(aws ec2 describe-network-interfaces --network-interface-ids $eni --query 'NetworkInterfaces[0].Status' --output text 2>/dev/null || echo "unknown")
      echo "        Status: $ENI_STATUS"
      
      if [ "$ENI_STATUS" = "available" ]; then
        echo "        🗑️  Eliminando ENI disponible..."
        aws ec2 delete-network-interface --network-interface-id $eni 2>/dev/null && \
          echo "        ✅ ENI eliminado" || \
          echo "        ⚠️  No se pudo eliminar"
      else
        echo "        ⏳ ENI en uso, esperara a desconexión..."
      fi
    done
  else
    echo "   ✅ No hay ENIs bloqueantes"
  fi
else
  echo "   ✅ No hay VPC"
fi

# 5. Esperar y reintentar delete-stack
echo ""
echo "5️⃣  Esperando 30 segundos para que recursos se liberen..."
sleep 30

echo ""
echo "6️⃣  Intentando eliminar el stack ahora..."
aws cloudformation delete-stack --stack-name hospital-system 2>/dev/null && \
  echo "   ✅ Delete-stack ejecutado" || \
  echo "   ⚠️  Stack no existe o ya en proceso de eliminación"

echo ""
echo "7️⃣  Esperando eliminación completa (puede tomar hasta 5 minutos)..."
aws cloudformation wait stack-delete-complete --stack-name hospital-system 2>/dev/null && \
  echo "   ✅ Stack eliminado completamente" || \
  echo "   ⚠️  Timeout o stack ya eliminado"

# 8. Verificación final
echo ""
echo "8️⃣  Verificación final..."
STACK_EXISTS=$(aws cloudformation describe-stacks --stack-name hospital-system --query 'Stacks[0].StackStatus' --output text 2>&1 | grep -v "does not exist" || echo "DELETED")
echo "   Stack status: $STACK_EXISTS"

ECS_SERVICE=$(aws ecs describe-services --cluster hospital-cluster --services hospital-service --query 'services[0].status' --output text 2>/dev/null || echo "NOT_FOUND")
echo "   ECS Service: $ECS_SERVICE"

if [ -n "$VPC_ID" ] && [ "$VPC_ID" != "" ] && [ "$VPC_ID" != "None" ]; then
  VPC_EXISTS=$(aws ec2 describe-vpcs --vpc-ids $VPC_ID --query 'Vpcs[0].VpcId' --output text 2>/dev/null || echo "DELETED")
  echo "   VPC: $VPC_EXISTS"
fi

echo ""
echo "════════════════════════════════════════════════"
echo "  ✅ Limpieza completada"
echo "════════════════════════════════════════════════"
echo ""
echo "💡 Una vez verificado que todo esté limpio:"
echo "   ./scripts/deploy-aws.sh"
echo ""
