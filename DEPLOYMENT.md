# Deployment Notes - Hospital System

## Quick Start Checklist

### Primera vez desplegando

- [ ] 1. Configura AWS CLI: `aws configure`
- [ ] 2. Ejecuta prerequisites: `./scripts/setup-prerequisites.sh`
- [ ] 3. Crea IAM policy manualmente (ver output del script)
- [ ] 4. Despliega: `./scripts/deploy-aws.sh` (~15-20 min)
- [ ] 5. Prueba E2E: `./scripts/test-e2e.sh`

### Redeploy (después de cambios de código)

```bash
# Opción 1: Script automatizado (recomendado)
./scripts/deploy-aws.sh

# Opción 2: Manual (si necesitas control fino)
# 1. Build images
docker build -f apps/auth-service/Dockerfile -t $ECR/hospital-auth:latest .
docker build -f apps/hospital-core/Dockerfile -t $ECR/hospital-core:latest .

# 2. Push to ECR
docker push $ECR/hospital-auth:latest
docker push $ECR/hospital-core:latest

# 3. Force new ECS deployment
aws ecs update-service --cluster hospital-cluster --service hospital-service --force-new-deployment
```

## Cambios Críticos Implementados (FASE 0)

### 1. DB_SYNCHRONIZE Environment Variable

**Problema:** TypeORM no creaba tablas en producción.

**Archivos modificados:**
- `apps/auth-service/src/auth-service.module.ts` (línea 38)
- `apps/hospital-core/src/hospital-core.module.ts` (línea 99)  
- `infra/cloudformation.yml` (containers environment)

**Cambio:**
```typescript
// Antes
synchronize: config.get('NODE_ENV') !== 'production'

// Después  
synchronize: config.get('DB_SYNCHRONIZE', 'false') === 'true'
```

**⚠️ IMPORTANTE:** Después del primer deploy exitoso, cambiar a `'false'` y usar migraciones.

### 2. Auth Health Controller Path Fix

**Problema:** ALB no enrutaba `/health` porque listener rule requiere `/api/v1/auth/*`.

**Archivo:** `apps/auth-service/src/infrastructure/http/health.controller.ts`

**Cambio:**
```typescript
// Antes
@Controller('health')

// Después
@Controller('auth/health')  // Genera /auth/health → ALB matchea /api/v1/auth/health
```

### 3. SQS Consumer Implementation

**Archivo:** `apps/hospital-core/src/appointments/infrastructure/queue/sqs-appointment-consumer.service.ts`

**Key Points:**
- Long polling: 20 segundos (reduce llamadas API)
- Batch size: 10 mensajes
- Visibility timeout: 300 segundos (5 min)
- Usa `handler.process(requestId)` NO `handle()`

### 4. Lambda Dockerfile Single-Platform

**Archivo:** `apps/notification-service/Dockerfile.lambda`

**Build correcto:**
```bash
docker buildx build --platform linux/amd64 \
  --output type=docker \
  --provenance=false \
  --sbom=false \
  -f apps/notification-service/Dockerfile.lambda \
  -t $ECR/hospital-notification:latest .
```

**⚠️ CRÍTICO:** Sin estos flags, Lambda rechaza la imagen con "manifest not supported".

### 5. db-init Container Fix

**Archivo:** `infra/cloudformation.yml` - db-init container

**Problema:** psql sin database target fallaba.

**Solución:** Agregar `PGDATABASE=postgres` en environment variables.

## Problemas Conocidos y Soluciones

### Memory Constraints (t3.micro)

**Síntoma:** CloudFormation stuck 15+ min en `UPDATE_IN_PROGRESS`.

**Causa:** t3.micro (1GB RAM) no puede correr 2 tareas simultáneamente (~1.2GB necesario).

**Soluciones:**

1. **Aceptar downtime (desarrollo):**
   ```yaml
   DeploymentConfiguration:
     MinimumHealthyPercent: 0
     MaximumPercent: 100
   ```

2. **Upgrade instance (producción):**
   ```yaml
   InstanceType: t3.small  # +$14/mes
   ```

3. **Manual deployment:**
   ```bash
   # Detener tarea vieja antes de deploy
   ./scripts/recover-stack.sh
   ```

### Stack Stuck in Rollback

**Síntoma:** `UPDATE_ROLLBACK_IN_PROGRESS` por 20+ minutos.

**Solución:**
```bash
./scripts/recover-stack.sh
# Seleccionar opción 3 (delete + redeploy) si > 30 min
```

### Lambda "Invalid Revision" Error

**Síntoma:** `UpdateService` falla con invalid revision durante rollback.

**Solución:** Esperar que CloudFormation complete, luego manual update:
```bash
NEW_TASK_DEF=$(aws ecs list-task-definitions --family-prefix hospital-hospital --sort DESC --max-items 1 --query 'taskDefinitionArns[0]' --output text)
aws ecs update-service --cluster hospital-cluster --service hospital-service --task-definition $NEW_TASK_DEF
```

## IAM Policy Requirements

Usuario de deployment necesita permisos completos en:
- CloudFormation
- EC2
- ECS
- IAM
- Secrets Manager
- CloudWatch Logs
- SNS
- SQS
- Lambda
- ELB
- Auto Scaling
- SSM
- ECR

**Policy completa:** Ver `infra/cloudformation-deployment-policy.json`

## CloudFormation Template Changes

### Recursos agregados (FASE 0)

1. **SQS Queues:**
   - `AppointmentRequestsQueue` (visibility 300s, DLQ)
   - `AppointmentRequestsDLQ`
   - `NotificationQueue` (visibility 70s para Lambda 60s timeout)
   - `NotificationDLQ`

2. **SNS:**
   - Topic `hospital-events`
   - Subscription SNS → SQS (NotificationQueue)

3. **Lambda:**
   - Function `NotificationLambdaFunction` (256MB, 60s timeout)
   - Event Source Mapping SQS → Lambda (batch 10)
   - IAM Role con permisos SQS + CloudWatch Logs

4. **Environment Variables:**
   - `DB_SYNCHRONIZE: 'true'` (auth + core)
   - `PGDATABASE: postgres` (db-init)
   - `APPOINTMENT_QUEUE_URL` (hospital-core)
   - `SNS_TOPIC_ARN` (hospital-core)

### Recursos removidos

- **ECR Repositories:** Movidos a bootstrap infrastructure (crear manualmente antes de CloudFormation)

## Scripts Creados

| Script | Propósito | Cuándo usar |
|--------|-----------|-------------|
| `setup-prerequisites.sh` | Crea ECR repos, muestra instrucciones IAM | Una sola vez antes del primer deploy |
| `deploy-aws.sh` | Build + push + CloudFormation deploy | Cada vez que cambias código |
| `test-e2e.sh` | Test completo automático | Después de cada deploy |
| `recover-stack.sh` | Recuperación de stacks bloqueados | Cuando CloudFormation se atasca |

## Cost Breakdown

| Recurso | Configuración | Mensual |
|---------|---------------|---------|
| EC2 (t3.micro) | 1 instancia | ~$8.50 |
| ALB | Standard | ~$16 |
| Secrets Manager | 2 secrets | ~$0.80 |
| ECR + CloudWatch | Minimal | ~$1 |
| SQS + SNS + Lambda | Bajo tráfico | ~$0 (free tier) |
| **TOTAL** | | **~$26** |
| **Con 12 meses free tier** | | **~$17.80** |

**Trade-offs:**
- ✅ PostgreSQL + Redis en ECS ahorra ~$26/mes vs RDS + ElastiCache
- ❌ Sin backups automáticos ni HA (datos se pierden si EC2 se reemplaza)
- ❌ Rolling deployments limitados por memoria de t3.micro

## Post-Deployment Checklist

Después del primer deploy exitoso:

- [ ] Cambiar `DB_SYNCHRONIZE` a `'false'` en CloudFormation
- [ ] Crear migraciones TypeORM: `npm run migration:generate`
- [ ] Configurar CloudWatch Alarms:
  - ECS CPU > 80%
  - ECS Memory > 80%
  - ALB 5xx rate > 5%
  - SQS DLQ depth > 0
- [ ] Configurar SSL Certificate (ACM + ALB)
- [ ] Configurar dominio personalizado (Route53)
- [ ] Revisar CloudWatch Logs retention (actualmente 14 días)
- [ ] Configurar backup EBS o migrar a RDS

## Troubleshooting Commands

```bash
# Ver logs en tiempo real
aws logs tail /ecs/hospital/auth --follow
aws logs tail /ecs/hospital/core --follow
aws logs tail /aws/lambda/hospital-notification-handler --follow

# Estado del servicio ECS
aws ecs describe-services --cluster hospital-cluster --services hospital-service

# Eventos recientes de CloudFormation
aws cloudformation describe-stack-events --stack-name hospital-system --max-items 10

# Health checks
ALB_DNS=$(aws cloudformation describe-stacks --stack-name hospital-system --query 'Stacks[0].Outputs[?OutputKey==`AlbDnsName`].OutputValue' --output text)
curl http://$ALB_DNS/api/v1/auth/health
curl http://$ALB_DNS/api/v1/health

# Forzar nuevo deployment
aws ecs update-service --cluster hospital-cluster --service hospital-service --force-new-deployment

# Detener tarea actual
TASK=$(aws ecs list-tasks --cluster hospital-cluster --service-name hospital-service --query 'taskArns[0]' --output text)
aws ecs stop-task --cluster hospital-cluster --task $TASK --reason "Manual restart"
```

## Referencias

- **README completo:** `README.md`
- **CloudFormation template:** `infra/cloudformation.yml`
- **IAM policy:** `infra/cloudformation-deployment-policy.json`
- **Scripts:** `scripts/`
- **Dockerfile Lambda:** `apps/notification-service/Dockerfile.lambda`

---

**Última actualización:** Abril 15, 2026  
**Versión:** Post-FASE 0 con Lambda + SQS implementado
