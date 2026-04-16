#!/bin/bash

# Script de eliminación forzosa completa del Hospital System
# Usa eliminación manual agresiva cuando CloudFormation está bloqueado

set -e

echo "════════════════════════════════════════════════"
echo "  🚨 ELIMINACIÓN FORZOSA - HOSPITAL SYSTEM"
echo "════════════════════════════════════════════════"
echo ""
echo "⚠️  Este script realiza eliminación AGRESIVA de recursos"
echo "   Use solo cuando CloudFormation esté bloqueado"
echo ""
read -p "¿Continuar con eliminación forzosa? (y/N): " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "❌ Cancelado por el usuario"
  exit 1
fi

echo ""
echo "════════════════════════════════════════════════"
echo "  FASE 1: LIMPIEZA ECS"
echo "════════════════════════════════════════════════"

# 1. Detener todas las tareas ECS
echo ""
echo "1️⃣  Deteniendo tareas ECS..."
TASKS=$(aws ecs list-tasks --cluster hospital-cluster --query 'taskArns' --output text --no-cli-pager 2>/dev/null || echo "")
if [ -n "$TASKS" ] && [ "$TASKS" != "None" ]; then
  echo "$TASKS" | tr '\t' '\n' | while read task; do
    if [ -n "$task" ]; then
      echo "   🗑️  Deteniendo: $(basename $task)"
      aws ecs stop-task --cluster hospital-cluster --task "$task" --no-cli-pager >/dev/null 2>&1 || true
    fi
  done
  echo "   ✅ Tareas detenidas"
else
  echo "   ✅ No hay tareas activas"
fi

# 2. Eliminar ECS Service forzadamente
echo ""
echo "2️⃣  Eliminando ECS Service (force)..."
aws ecs delete-service \
  --cluster hospital-cluster \
  --service hospital-service \
  --force \
  --no-cli-pager >/dev/null 2>&1 && \
  echo "   ✅ Service eliminado" || \
  echo "   ⚠️  Service no existe o ya eliminado"

sleep 3

echo ""
echo "════════════════════════════════════════════════"
echo "  FASE 2: LIMPIEZA EC2/VPC"
echo "════════════════════════════════════════════════"

# 3. Buscar VPC del stack
echo ""
echo "3️⃣  Buscando VPC del hospital-system..."
VPC_ID=$(aws ec2 describe-vpcs \
  --filters "Name=tag:aws:cloudformation:stack-name,Values=hospital-system" \
  --query 'Vpcs[0].VpcId' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "")

if [ "$VPC_ID" = "" ] || [ "$VPC_ID" = "None" ]; then
  echo "   ⚠️  VPC no encontrado (puede ya estar eliminado)"
  VPC_EXISTS=false
else
  echo "   ✅ VPC encontrado: $VPC_ID"
  VPC_EXISTS=true
fi

# 4. Buscar y terminar instancias EC2
if [ "$VPC_EXISTS" = true ]; then
  echo ""
  echo "4️⃣  Buscando instancias EC2 en el VPC..."
  INSTANCES=$(aws ec2 describe-instances \
    --filters "Name=vpc-id,Values=$VPC_ID" "Name=instance-state-name,Values=running,pending,stopping,stopped" \
    --query 'Reservations[].Instances[].InstanceId' \
    --output text \
    --no-cli-pager 2>/dev/null || echo "")
  
  if [ -n "$INSTANCES" ] && [ "$INSTANCES" != "None" ]; then
    echo "$INSTANCES" | tr '\t' '\n' | while read instance; do
      if [ -n "$instance" ]; then
        echo "   🗑️  Terminando instancia: $instance"
        aws ec2 terminate-instances --instance-ids "$instance" --no-cli-pager >/dev/null 2>&1 || true
      fi
    done
    echo "   ✅ Instancias terminándose"
    
    # Esperar a que terminen
    echo ""
    echo "5️⃣  Esperando terminación de instancias (30s)..."
    sleep 30
    echo "   ✅ Espera completada"
  else
    echo "   ✅ No hay instancias activas"
  fi
fi

# 5. Limpiar ENIs disponibles
if [ "$VPC_EXISTS" = true ]; then
  echo ""
  echo "6️⃣  Buscando ENIs bloqueantes..."
  ENIS=$(aws ec2 describe-network-interfaces \
    --filters "Name=vpc-id,Values=$VPC_ID" \
    --query 'NetworkInterfaces[?Status==`available`].NetworkInterfaceId' \
    --output text \
    --no-cli-pager 2>/dev/null || echo "")
  
  if [ -n "$ENIS" ] && [ "$ENIS" != "None" ]; then
    echo "$ENIS" | tr '\t' '\n' | while read eni; do
      if [ -n "$eni" ]; then
        echo "   🗑️  Eliminando ENI: $eni"
        aws ec2 delete-network-interface --network-interface-id "$eni" --no-cli-pager >/dev/null 2>&1 || \
          echo "      ⚠️  No se pudo eliminar (puede estar en uso)"
      fi
    done
    echo "   ✅ ENIs procesados"
  else
    echo "   ✅ No hay ENIs disponibles para eliminar"
  fi
fi

echo ""
echo "════════════════════════════════════════════════"
echo "  FASE 3: LIMPIEZA CLOUDFORMATION"
echo "════════════════════════════════════════════════"

# 6. Eliminar ECS Cluster
echo ""
echo "7️⃣  Eliminando ECS Cluster..."
aws ecs delete-cluster \
  --cluster hospital-cluster \
  --no-cli-pager >/dev/null 2>&1 && \
  echo "   ✅ Cluster eliminado" || \
  echo "   ⚠️  Cluster no existe o contiene instancias (se limpiará con stack)"

# 7. Forzar eliminación del CloudFormation stack
echo ""
echo "8️⃣  Forzando eliminación del CloudFormation stack..."
aws cloudformation delete-stack --stack-name hospital-system --no-cli-pager 2>&1 && \
  echo "   ✅ Delete-stack ejecutado" || \
  echo "   ⚠️  Stack no existe o ya en proceso de eliminación"

echo ""
echo "9️⃣  Esperando eliminación completa del stack..."
echo "   (Esto puede tomar 2-5 minutos)"
aws cloudformation wait stack-delete-complete --stack-name hospital-system 2>&1 && \
  echo "   ✅ Stack eliminado completamente" || \
  echo "   ⚠️  Timeout o stack ya eliminado"

echo ""
echo "════════════════════════════════════════════════"
echo "  FASE 4: VERIFICACIÓN COMPLETA"
echo "════════════════════════════════════════════════"

ERRORS=0

# Verificar CloudFormation Stack
echo ""
echo "🔍 1. CloudFormation Stack..."
STACK_STATUS=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query 'Stacks[0].StackStatus' \
  --output text \
  --no-cli-pager 2>&1 || echo "DELETED")

if echo "$STACK_STATUS" | grep -q "does not exist\|DELETED"; then
  echo "   ✅ Stack eliminado correctamente"
else
  echo "   ❌ Stack aún existe: $STACK_STATUS"
  ERRORS=$((ERRORS + 1))
fi

# Verificar ECS Service
echo ""
echo "🔍 2. ECS Service..."
ECS_SERVICE=$(aws ecs describe-services \
  --cluster hospital-cluster \
  --services hospital-service \
  --query 'services[0].status' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "NOT_FOUND")

if [ "$ECS_SERVICE" = "NOT_FOUND" ]; then
  echo "   ✅ Service no existe"
elif [ "$ECS_SERVICE" = "INACTIVE" ] || [ "$ECS_SERVICE" = "DRAINING" ]; then
  echo "   ⚠️  Service en estado: $ECS_SERVICE (se limpiará en 24-48h)"
else
  echo "   ❌ Service aún activo: $ECS_SERVICE"
  ERRORS=$((ERRORS + 1))
fi

# Verificar ECS Cluster
echo ""
echo "🔍 3. ECS Cluster..."
ECS_CLUSTER=$(aws ecs describe-clusters \
  --clusters hospital-cluster \
  --query 'clusters[0].status' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "NOT_FOUND")

if [ "$ECS_CLUSTER" = "NOT_FOUND" ]; then
  echo "   ✅ Cluster no existe"
elif [ "$ECS_CLUSTER" = "INACTIVE" ]; then
  echo "   ⚠️  Cluster INACTIVE (se limpiará en 24-48h)"
else
  echo "   ❌ Cluster aún activo: $ECS_CLUSTER"
  ERRORS=$((ERRORS + 1))
fi

# Verificar Tareas ECS
echo ""
echo "🔍 4. Tareas ECS..."
TASKS_COUNT=$(aws ecs list-tasks \
  --cluster hospital-cluster \
  --query 'length(taskArns)' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "0")

if [ "$TASKS_COUNT" = "0" ]; then
  echo "   ✅ No hay tareas running"
else
  echo "   ⚠️  Aún hay $TASKS_COUNT tareas"
fi

# Verificar Instancias EC2
echo ""
echo "🔍 5. Instancias EC2..."
if [ "$VPC_EXISTS" = true ] && [ "$VPC_ID" != "" ]; then
  EC2_COUNT=$(aws ec2 describe-instances \
    --filters "Name=vpc-id,Values=$VPC_ID" "Name=instance-state-name,Values=running,pending,stopping,stopped" \
    --query 'length(Reservations[].Instances[])' \
    --output text \
    --no-cli-pager 2>/dev/null || echo "0")
  
  if [ "$EC2_COUNT" = "0" ]; then
    echo "   ✅ No hay instancias activas"
  else
    echo "   ⚠️  Aún hay $EC2_COUNT instancias"
  fi
else
  echo "   ✅ VPC no existe"
fi

# Verificar VPC
echo ""
echo "🔍 6. VPC..."
if [ "$VPC_EXISTS" = true ] && [ "$VPC_ID" != "" ]; then
  VPC_CHECK=$(aws ec2 describe-vpcs \
    --vpc-ids "$VPC_ID" \
    --query 'Vpcs[0].VpcId' \
    --output text \
    --no-cli-pager 2>/dev/null || echo "DELETED")
  
  if [ "$VPC_CHECK" = "DELETED" ] || echo "$VPC_CHECK" | grep -q "InvalidVpcID"; then
    echo "   ✅ VPC eliminado"
  else
    echo "   ⚠️  VPC aún existe: $VPC_ID"
  fi
else
  echo "   ✅ VPC no existía o ya eliminado"
fi

# Verificar ALB
echo ""
echo "🔍 7. Application Load Balancer..."
ALB_COUNT=$(aws elbv2 describe-load-balancers \
  --query 'length(LoadBalancers[?contains(LoadBalancerName, `hospital`)])' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "0")

if [ "$ALB_COUNT" = "0" ]; then
  echo "   ✅ No hay ALBs"
else
  echo "   ⚠️  Aún hay $ALB_COUNT ALBs"
fi

# Verificar Target Groups
echo ""
echo "🔍 8. Target Groups..."
TG_COUNT=$(aws elbv2 describe-target-groups \
  --query 'length(TargetGroups[?contains(TargetGroupName, `hospital`)])' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "0")

if [ "$TG_COUNT" = "0" ]; then
  echo "   ✅ No hay Target Groups"
else
  echo "   ⚠️  Aún hay $TG_COUNT Target Groups"
fi

# Verificar Security Groups
echo ""
echo "🔍 9. Security Groups..."
SG_COUNT=$(aws ec2 describe-security-groups \
  --filters "Name=group-name,Values=*hospital*" \
  --query 'length(SecurityGroups)' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "0")

if [ "$SG_COUNT" = "0" ]; then
  echo "   ✅ No hay Security Groups"
else
  echo "   ⚠️  Aún hay $SG_COUNT Security Groups"
fi

# Verificar SNS Topics
echo ""
echo "🔍 10. SNS Topics..."
SNS_COUNT=$(aws sns list-topics \
  --query 'length(Topics[?contains(TopicArn, `hospital`)])' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "0")

if [ "$SNS_COUNT" = "0" ]; then
  echo "   ✅ No hay SNS Topics"
else
  echo "   ⚠️  Aún hay $SNS_COUNT SNS Topics"
fi

# Verificar SQS Queues
echo ""
echo "🔍 11. SQS Queues..."
SQS_QUEUES=$(aws sqs list-queues \
  --queue-name-prefix hospital \
  --query 'QueueUrls' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "")

if [ -z "$SQS_QUEUES" ] || [ "$SQS_QUEUES" = "None" ]; then
  echo "   ✅ No hay SQS Queues"
else
  echo "   ⚠️  Aún hay queues: $(echo $SQS_QUEUES | wc -w)"
fi

# Verificar Lambda Functions
echo ""
echo "🔍 12. Lambda Functions..."
LAMBDA_COUNT=$(aws lambda list-functions \
  --query 'length(Functions[?contains(FunctionName, `hospital`)])' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "0")

if [ "$LAMBDA_COUNT" = "0" ]; then
  echo "   ✅ No hay Lambda Functions"
else
  echo "   ⚠️  Aún hay $LAMBDA_COUNT Lambda Functions"
fi

# Verificar Secrets Manager
echo ""
echo "🔍 13. Secrets Manager..."
SECRETS=$(aws secretsmanager list-secrets \
  --query 'SecretList[?contains(Name, `hospital`)].Name' \
  --output text \
  --no-cli-pager 2>/dev/null || echo "")

if [ -z "$SECRETS" ] || [ "$SECRETS" = "None" ]; then
  echo "   ✅ Secrets eliminados (CloudFormation los recreará)"
else
  echo "   ⚠️  Aún hay secrets: $SECRETS"
  echo "      (Pueden haberse creado manualmente)"
fi

# Resumen final
echo ""
echo "════════════════════════════════════════════════"
if [ $ERRORS -eq 0 ]; then
  echo "  ✅✅✅ ELIMINACIÓN COMPLETA EXITOSA ✅✅✅"
else
  echo "  ⚠️  ELIMINACIÓN CON $ERRORS ERRORES"
fi
echo "════════════════════════════════════════════════"
echo ""

if [ $ERRORS -eq 0 ]; then
  echo "💡 Todo limpio. Listo para redeploy:"
  echo "   ./scripts/deploy-aws.sh"
else
  echo "💡 Revisa los recursos marcados con ❌"
  echo "   Puede requerir eliminación manual adicional"
fi

echo ""
exit $ERRORS
