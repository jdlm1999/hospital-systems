# Scripts de Deployment y Gestión

## 📋 Scripts Principales

### 1. `setup-prerequisites.sh`
**Cuándo usar:** Primera vez antes de cualquier deployment

**Qué hace:**
- Crea repositorios ECR (hospital-auth, hospital-core, hospital-notification)
- Configura lifecycle policies (mantener últimas 10 imágenes)
- Muestra instrucciones para configurar IAM policy

**Ejecución:**
```bash
./scripts/setup-prerequisites.sh
```

**Nota:** Solo necesitas ejecutarlo UNA VEZ. Los repositorios ECR persisten entre deployments.

---

### 2. `deploy-aws.sh` ⭐
**Cuándo usar:** Deployment principal a AWS

**Qué hace:**
1. Login a ECR
2. Build de 3 imágenes Docker (auth, core, notification)
3. Push imágenes a ECR
4. Deploy CloudFormation stack
5. Espera a que ECS services estén estables
6. Muestra ALB DNS para testing

**Ejecución:**
```bash
./scripts/deploy-aws.sh
```

**Duración:** 15-20 minutos

**Secrets Manager:** CloudFormation los crea automáticamente con valores aleatorios seguros:
- `hospital/db/credentials` (usuario: hospital_user, password: aleatorio)
- `hospital/jwt/secret` (token JWT aleatorio)

---

### 3. `delete-stack.sh`
**Cuándo usar:** Eliminar todo de AWS limpiamente (stack funcionando o en estado normal)

**Qué hace:**
1. Elimina CloudFormation stack (espera terminación)
2. Elimina Secrets Manager (creados por CloudFormation)
3. Pregunta si eliminar imágenes ECR (opcional)
4. Verifica limpieza completa

**Ejecución:**
```bash
./scripts/delete-stack.sh
```

**Duración:** 3-5 minutos

**Importante:** 
- Las imágenes ECR ocupan ~$0.10/mes pero preservarlas acelera deployments futuros
- Eliminar el stack NO elimina automáticamente los repos ECR (solo las imágenes si lo solicitas)

---

### 3b. `force-delete-all.sh` 🆘
**Cuándo usar:** Stack BLOQUEADO en ROLLBACK_FAILED o UPDATE_ROLLBACK_IN_PROGRESS por más de 30 minutos

**Qué hace:**
1. Detiene todas las tareas ECS forzadamente
2. Elimina ECS service con --force
3. Termina instancias EC2 del cluster
4. Espera terminación (30s)
5. Limpia ENIs disponibles que bloquean VPC
6. Intenta eliminar ECS cluster
7. Fuerza delete-stack de CloudFormation
8. Espera eliminación completa
9. **Verifica 13 tipos de recursos:**
   - CloudFormation Stack
   - ECS Service/Cluster/Tasks
   - EC2 Instances
   - VPC
   - ALB + Target Groups
   - Security Groups
   - SNS Topics
   - SQS Queues
   - Lambda Functions
   - Secrets Manager

**Ejecución:**
```bash
./scripts/force-delete-all.sh
```

**Duración:** 3-6 minutos (incluyendo esperas)

**⚠️ Advertencias:**
- Solicita confirmación antes de ejecutar
- Usa eliminación agresiva (bypasses CloudFormation)
- Solo usar cuando CloudFormation completamente bloqueado
- Exit code != 0 si quedan recursos huérfanos

**Verificación:**
- ✅ = Recurso eliminado correctamente
- ⚠️ = Recurso en estado INACTIVE (se limpiará en 24-48h)
- ❌ = Recurso aún activo (requiere intervención)

---

### 4. `test-e2e.sh`
**Cuándo usar:** Después de un deployment exitoso

**Qué hace:**
1. Registra usuario admin
2. Crea paciente (verifica evento PATIENT_WELCOME en Lambda)
3. Crea doctor
4. Crea cita asíncrona vía SQS
5. Polling hasta COMPLETED/FAILED
6. Verifica eventos en Lambda logs

**Ejecución:**
```bash
./scripts/test-e2e.sh
```

**Duración:** 60-90 segundos

**Validaciones:**
- Todos los UUIDs deben ser reales (no null) → Base de datos funcional
- Eventos Lambda encontrados → SNS → SQS → Lambda funcionando
- Cita asíncrona completa → Consumer SQS procesando correctamente

---

### 5. `create-multiple-db.sh`
**Cuándo usar:** Desarrollo local con Docker Compose

**Qué hace:**
- Crea bases de datos PostgreSQL: `hospital_auth` y `hospital_core`
- Script ejecutado automáticamente por docker-compose.yml

**Nota:** No necesario para deployment AWS (RDS no se usa, PostgreSQL en contenedor)

---

## 🔧 Scripts de Debug (`scripts/debug/`)

### `monitor-stack.sh`
Monitorea CloudFormation cada 2 minutos, detecta cambios de estado.

**Útil cuando:** Stack atascado en UPDATE_ROLLBACK_IN_PROGRESS > 30 min

```bash
./scripts/debug/monitor-stack.sh
```

---

### `recover-stack.sh`
Recuperación interactiva de stacks bloqueados.

**3 opciones:**
1. Esperar pacientemente (30-60 min)
2. Force cleanup ECS + continue rollback
3. Delete stack y redeploy

**Útil cuando:** CloudFormation en estado indefinido

```bash
./scripts/debug/recover-stack.sh
```

---

### `nuclear-cleanup.sh`
Eliminación manual recursos por recursos (último recurso).

**Secuencia:**
1. ECS service
2. ECS tasks
3. ECS cluster
4. ALB target groups
5. Application Load Balancer
6. Security groups
7. Intento delete-stack

**⚠️ Advertencia:** 
- Alto riesgo de recursos huérfanos
- Solo usar si CloudFormation completamente bloqueado (90+ minutos)
- Requiere limpieza manual de VPC/subnets si falla

```bash
./scripts/debug/nuclear-cleanup.sh
```

---

## 🚀 Flujo de Trabajo Completo

### Primera vez (setup inicial):
```bash
# 1. Crear repositorios ECR
./scripts/setup-prerequisites.sh

# 2. Configurar IAM policy (seguir instrucciones del script anterior)

# 3. Deploy
./scripts/deploy-aws.sh

# 4. Validar
./scripts/test-e2e.sh
```

### Actualizaciones de código:
```bash
# Build, push y deploy
./scripts/deploy-aws.sh

# Validar cambios
./scripts/test-e2e.sh
```

### Limpieza completa:
```bash
# Normal (stack funcional)
./scripts/delete-stack.sh

# Forzosa (stack bloqueado > 30 min)
./scripts/force-delete-all.sh
```

---

## ⚠️ Problemas Comunes

### 1. "Secret already exists"
**Causa:** Intentaste crear secrets manualmente antes del deploy

**Solución:**
```bash
# Eliminar secrets manuales
aws secretsmanager delete-secret --secret-id hospital/db/credentials --force-delete-without-recovery
aws secretsmanager delete-secret --secret-id hospital/jwt/secret --force-delete-without-recovery

# Redeploy (CloudFormation los creará)
./scripts/deploy-aws.sh
```

### 2. Stack en ROLLBACK_COMPLETE
**Solución:**
```bash
# Eliminar y redeploy
./scripts/delete-stack.sh
./scripts/deploy-aws.sh
```

### 3. Stack bloqueado > 30 minutos (ROLLBACK_FAILED, UPDATE_ROLLBACK_IN_PROGRESS)
**Síntomas:**
- Stack en ROLLBACK_FAILED o UPDATE_ROLLBACK_IN_PROGRESS
- Comandos CloudFormation retornan ValidationError
- Recursos como VPCGatewayAttachment o ECS Service no terminan
- Ya pasaron más de 30 minutos

**Solución RECOMENDADA:**
```bash
# Eliminación forzosa completa con verificación
./scripts/force-delete-all.sh
```

**Solución alternativa (script interactivo):**
```bash
./scripts/debug/recover-stack.sh
```

**Solución extrema (si nada funciona):**
```bash
./scripts/debug/nuclear-cleanup.sh
```

---

## 📊 Costos AWS

Con estos scripts desplegados:
- **EC2 t3.micro:** ~$7.50/mes (750h gratis primer año)
- **ECR storage:** ~$0.10/mes (3 repos, ~10 imágenes)
- **Secrets Manager:** $0.80/mes (2 secrets × $0.40)
- **Data transfer:** ~$1.00/mes (estimado bajo uso)

**Total:** ~$9.40/mes (sin free tier)  
**Con free tier:** ~$2.40/mes (primer año)

---

## 🔐 Gestión de Secrets

**CloudFormation crea automáticamente:**
- `hospital/db/credentials`: Usuario `hospital_user` + password aleatorio
- `hospital/jwt/secret`: Token JWT de 64 caracteres aleatorios

**NO es necesario crear manualmente los secrets.**

Si necesitas ver los valores (para debugging):
```bash
# Ver DB credentials
aws secretsmanager get-secret-value --secret-id hospital/db/credentials --query SecretString --output text | jq

# Ver JWT secret
aws secretsmanager get-secret-value --secret-id hospital/jwt/secret --query SecretString --output text
```

---

## 📝 Notas

1. **Memoria insuficiente (t3.micro 1GB):** 
   - Rolling deployments pueden fallar
   - Recomendado: t3.small (2GB) o MinimumHealthyPercent: 0
   - Ver README principal para opciones

2. **ECR repositorios persisten:**
   - `delete-stack.sh` NO elimina los repos, solo las imágenes (opcional)
   - Los repos sobreviven entre deployments
   - Para eliminar repos: AWS Console o `aws ecr delete-repository`

3. **Secrets Manager persisten si eliminas manualmente el stack:**
   - Si haces `aws cloudformation delete-stack` directamente (sin script)
   - Los secrets pueden quedar huérfanos
   - Usar `./scripts/delete-stack.sh` para limpieza completa
