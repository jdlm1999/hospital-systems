#!/bin/bash

# Script para eliminar completamente el stack de AWS
# Incluye: CloudFormation stack, Secrets Manager, ECR images (opcional)

set -e

STACK_NAME="hospital-system"

echo "════════════════════════════════════════════════"
echo "  🗑️  Eliminación completa del Hospital System"
echo "════════════════════════════════════════════════"
echo ""

# Verificar que el stack existe
echo "1️⃣  Verificando stack..."
STACK_STATUS=$(aws cloudformation describe-stacks \
  --stack-name $STACK_NAME \
  --query 'Stacks[0].StackStatus' \
  --output text 2>/dev/null || echo "NOT_FOUND")

if [ "$STACK_STATUS" = "NOT_FOUND" ]; then
  echo "   ⚠️  Stack no existe, continuando con limpieza de secrets..."
else
  echo "   ✅ Stack encontrado: $STACK_STATUS"
  
  # Eliminar stack
  echo ""
  echo "2️⃣  Eliminando CloudFormation stack..."
  aws cloudformation delete-stack --stack-name $STACK_NAME
  echo "   🔄 Esperando eliminación completa (puede tomar 3-5 minutos)..."
  aws cloudformation wait stack-delete-complete --stack-name $STACK_NAME 2>/dev/null && \
    echo "   ✅ Stack eliminado" || \
    echo "   ⚠️  Timeout o stack ya eliminado"
fi

# Eliminar Secrets Manager (creados por CloudFormation)
echo ""
echo "3️⃣  Eliminando Secrets Manager..."
for secret in "hospital/db/credentials" "hospital/jwt/secret"; do
  aws secretsmanager delete-secret \
    --secret-id $secret \
    --force-delete-without-recovery \
    --no-cli-pager >/dev/null 2>&1 && \
    echo "   ✅ $secret eliminado" || \
    echo "   ⚠️  $secret no existe o ya eliminado"
done

# Preguntar si eliminar imágenes ECR
echo ""
echo "4️⃣  ¿Eliminar imágenes de ECR?"
echo "   💡 Las imágenes ECR ocupan espacio (~$0.10/mes)"
echo "   💡 Si las eliminas, el próximo deploy tardará más (rebuild)"
read -p "   Eliminar imágenes ECR? (y/N): " -n 1 -r
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
  echo "   🗑️  Eliminando imágenes ECR..."
  for repo in hospital-auth hospital-core hospital-notification; do
    IMAGE_IDS=$(aws ecr list-images \
      --repository-name $repo \
      --query 'imageIds[*]' \
      --output json 2>/dev/null || echo "[]")
    
    if [ "$IMAGE_IDS" != "[]" ]; then
      aws ecr batch-delete-image \
        --repository-name $repo \
        --image-ids "$IMAGE_IDS" \
        --no-cli-pager >/dev/null 2>&1 && \
        echo "      ✅ $repo limpiado" || \
        echo "      ⚠️  $repo: error o ya limpio"
    else
      echo "      ⚠️  $repo: sin imágenes"
    fi
  done
else
  echo "   ⏭️  Imágenes ECR preservadas"
fi

# Verificar limpieza
echo ""
echo "5️⃣  Verificación final..."

# Verificar stack
FINAL_STACK=$(aws cloudformation describe-stacks \
  --stack-name $STACK_NAME \
  --query 'Stacks[0].StackStatus' \
  --output text 2>/dev/null || echo "DELETED")
echo "   Stack: $FINAL_STACK"

# Verificar secrets
SECRETS=$(aws secretsmanager list-secrets \
  --query 'SecretList[?contains(Name, `hospital`)].Name' \
  --output text --no-cli-pager 2>/dev/null || echo "")
if [ -z "$SECRETS" ]; then
  echo "   Secrets: ✅ Eliminados"
else
  echo "   Secrets: ⚠️  Aún existen: $SECRETS"
fi

# Verificar ECS clusters inactivos
ECS_CLUSTER=$(aws ecs describe-clusters \
  --clusters hospital-cluster \
  --query 'clusters[0].status' \
  --output text 2>/dev/null || echo "NOT_FOUND")
if [ "$ECS_CLUSTER" = "INACTIVE" ]; then
  echo "   ECS Cluster: ⚠️  INACTIVE (se eliminará en 24-48h)"
elif [ "$ECS_CLUSTER" = "NOT_FOUND" ]; then
  echo "   ECS Cluster: ✅ Eliminado"
else
  echo "   ECS Cluster: ⚠️  $ECS_CLUSTER"
fi

echo ""
echo "════════════════════════════════════════════════"
echo "  ✅ Limpieza completa"
echo "════════════════════════════════════════════════"
echo ""
echo "💡 Para volver a desplegar:"
echo "   ./scripts/deploy-aws.sh"
echo ""
