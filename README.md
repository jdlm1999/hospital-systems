# Hospital Management System — Backend Microservices

Sistema backend construido con **NestJS** para gestionar pacientes, médicos y citas médicas de un hospital. Construido siguiendo **Arquitectura Hexagonal** con **CQRS**, seguridad completa **JWT + RBAC** y **bloqueo pesimista** para prevenir reservas duplicadas.

> **Versión actual** — 3 microservicios + API Gateway + Redis + RabbitMQ (local) / SNS+SQS (AWS). **294 pruebas aprobadas**, cobertura de ramas ≥ 100%. IaC con **AWS CloudFormation** (1 template), CI/CD con **GitHub Actions**. Listo para despliegue en producción.

---

## Tabla de Contenidos

- [Descripción de la Arquitectura](#descripción-de-la-arquitectura)
- [Servicios](#servicios)
- [Stack Tecnológico](#stack-tecnológico)
- [Prerrequisitos](#prerrequisitos)
- [Inicio Rápido — Docker (Recomendado)](#inicio-rápido--docker-recomendado)
- [Inicio Rápido — Desarrollo Local](#inicio-rápido--desarrollo-local)
- [Despliegue en AWS (CloudFormation)](#despliegue-en-aws-cloudformation)
- [Variables de Entorno](#variables-de-entorno)
- [Documentación de la API](#documentación-de-la-api)
- [Autenticación y Roles](#autenticación-y-roles)
- [Pruebas con cURL](#pruebas-con-curl)
- [Ejecución de Pruebas](#ejecución-de-pruebas)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Decisiones de Diseño Clave](#decisiones-de-diseño-clave)
- [Notas de Implementación y Despliegue](#notas-de-implementación-y-despliegue)

---

## Descripción de la Arquitectura

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          Client / Swagger UI                             │
└─────────────────────────────┬───────────────────────────────────────────┘
                               │  :80
              ┌────────────────▼────────────────┐
              │        Nginx API Gateway         │
              │  - Rate limiting (IP-based)      │
              │  - Route: /auth/* → :3001        │
              │  - Route: /api/* → :3000         │
              └───────┬─────────────┬────────────┘
                      │             │
                :3001 │       :3000 │
┌─────────────────────┴──┐  ┌──────┴──────────────────────────────────┐
│      auth-service       │  │            hospital-core                │
│                         │  │                                         │
│  POST /auth/register    │  │  /patients  /doctors  /appointments     │
│  POST /auth/login       │  │                                         │
│  GET  /auth/me          │  │  ← validates JWT issued by auth-service │
│                         │  │  ← caches reads in Redis                │
│  Issues JWT tokens ─────┼──┼──  publishes domain events to RabbitMQ  │
└──────────┬──────────────┘  └──────────────┬────────────────────────┘
           │                                │
           └──────────────┬─────────────────┘
                          │
         ┌────────────────┴────────────────────────────┐
         │            Infrastructure Layer              │
         │                                             │
         │  ┌────────────┐  ┌────────┐  ┌──────────┐  │
         │  │ PostgreSQL │  │ Redis  │  │ RabbitMQ │  │
         │  │ hospital_  │  │ Cache  │  │ Events   │  │
         │  │ auth+core  │  │ :6379  │  │ :5672    │  │
         │  └────────────┘  └────────┘  └────┬─────┘  │
         └───────────────────────────────────┼─────────┘
                                             │
                              ┌──────────────▼──────────┐
                              │   notification-service   │
                              │  Consumes domain events  │
                              │  Sends emails/SMS/push   │
                              └──────────────────────────┘
```

Cada servicio sigue la **Arquitectura Hexagonal**:

```
src/
 └── <module>/
      ├── domain/              # Pure business logic — no framework deps
      │    ├── entities/       # Aggregates with value objects
      │    ├── repositories/   # Interfaces (ports)
      │    └── value-objects/  # IdNumber, Email — enforce invariants
      ├── application/         # Use cases
      │    ├── commands/       # Write operations (CUD)
      │    ├── queries/        # Read operations
      │    └── handlers/       # One handler per command/query (CQRS)
      └── infrastructure/      # Framework & I/O details
           ├── persistence/    # TypeORM entities + repository impl
           └── http/           # Controllers, DTOs, Swagger decorators
```

---

## Servicios

| Servicio | Puerto | Descripción |
|---|---|---|
| `nginx` (API Gateway) | `80` | Único punto de entrada. Rate limiting por IP, routing |
| `auth-service` | `3001` | Registro de usuarios, inicio de sesión, emisión de JWT |
| `hospital-core` | `3000` | Pacientes, médicos, citas médicas, órdenes médicas |
| `notification-service` | — | Worker que consume eventos de RabbitMQ y despacha notificaciones |

---

## Stack Tecnológico

| Área | Tecnología | Motivo |
|---|---|---|
| Framework | NestJS (monorepo) | Soporte nativo de CQRS, DI, modular |
| Arquitectura | Hexagonal + CQRS | Dominio aislado de la infra; handlers son unidades puras |
| ORM | TypeORM | Permanece en la capa de infra; entidades de dominio limpias |
| Base de datos | PostgreSQL | Relacional, soporta `SELECT FOR UPDATE` para bloqueos |
| Autenticación | JWT (passport-jwt) | Sin estado, desacoplado — reemplazable por Cognito |
| Validación | class-validator | Declarativo, se integra con los pipes de NestJS |
| Documentación | Swagger / OpenAPI | Generada automáticamente desde decorators |
| Contenedores | Docker + Compose | Entorno reproducible |
| Pruebas | Jest + TDD | Escritas antes de la implementación; cobertura >80% |
| Concurrencia | Bloqueo pesimista | `SELECT FOR UPDATE` previene reservas dobles a nivel de BD |
| API Gateway | Nginx | Rate limiting por IP, routing centralizado, punto único de entrada |
| Rate Limiting | `@nestjs/throttler` | Protección por endpoint a nivel de aplicación (5 req/min en login) |
| Cache | Redis + ioredis | Cache-aside en queries de lectura frecuente; TTL configurable por recurso |
| Event Bus (local) | RabbitMQ + amqplib | Topic exchange `hospital.events`; desacopla notificaciones del dominio |
| Event Bus (AWS) | SNS + SQS | Reemplaza RabbitMQ en producción; seleccionable vía `EVENT_BUS_PROVIDER` |
| Cola de citas (local) | RabbitMQ (direct queue `appointment.requests`) | Procesamiento async de citas; desacopla HTTP de la lógica de reserva |
| Cola de citas (AWS) | SQS | Reemplaza RabbitMQ para la cola de citas en producción; seleccionable vía `APPOINTMENT_QUEUE_PROVIDER` |
| Notificaciones (local) | notification-service | Worker NestJS que consume eventos de RabbitMQ (pendiente en AWS) |
| IaC | AWS CloudFormation (YAML) | 1 template: VPC, ALB, ECS EC2 con PostgreSQL + Redis como contenedores |
| CI/CD | GitHub Actions + OIDC | Test → ECR push → `cloudformation deploy` en cada push a `main` |

---

## Prerrequisitos

- **Docker** ≥ 24 y **Docker Compose** ≥ 2 (opción recomendada)
- **O bien**: Node.js ≥ 20 y PostgreSQL ≥ 16 (opción local)

---

## Inicio Rápido — Docker (Recomendado)

Levanta PostgreSQL y ambos servicios con un solo comando. No requiere instalación local de Node.js ni PostgreSQL.

```bash
# 1. Clone the repo
git clone <repository-url>
cd hospital-system

# 2. Copy environment file
cp .env.example .env

# 3. (Optional) Set a strong JWT secret in .env
#    JWT_SECRET=your-very-long-random-secret-here

# 4. Start everything
docker compose up -d

# 5. Verify services are healthy
docker compose ps
```

Deberías ver los seis contenedores con estado `healthy` o `running`:

```
NAME                       STATUS
hospital_postgres          Up ... (healthy)
hospital_auth              Up ... (healthy)
hospital_core              Up ... (healthy)
hospital_redis             Up ... (healthy)
hospital_rabbitmq          Up ... (healthy)
hospital_notification      Up ...
hospital_nginx             Up ...
```

> **Nota sobre las tablas de la base de datos:** El compose file corre con `NODE_ENV=development`, lo que habilita TypeORM `synchronize: true`. Las tablas se crean automáticamente en el primer arranque — no se necesitan migraciones para desarrollo local.

Los servicios estarán disponibles en:

| URL | Descripción |
|---|---|
| `http://localhost/api/v1/docs` | Hospital Core — Swagger UI (vía Nginx) |
| `http://localhost/api/v1/auth/docs` | Auth Service — Swagger UI (vía Nginx) |
| `http://localhost:3000/api/v1/docs` | Hospital Core — directo |
| `http://localhost:3001/api/v1/docs` | Auth Service — directo |
| `http://localhost:15672` | RabbitMQ Management UI (guest/guest) |
| `http://localhost:3000/api/v1/health` | Verificación de estado de Hospital Core |
| `http://localhost:3001/api/v1/health` | Verificación de estado de Auth Service |

**Detener todo:**

```bash
docker compose down

# To also remove the database volume:
docker compose down -v
```

**Ver logs:**

```bash
docker compose logs -f
docker compose logs -f hospital-core
docker compose logs -f auth-service
```

---

## Inicio Rápido — Desarrollo Local

Úsalo si quieres hot-reload durante el desarrollo.

### 1. Instalar dependencias

```bash
npm install
```

### 2. Iniciar PostgreSQL, Redis y RabbitMQ

```bash
# Start only the infrastructure containers
docker compose up -d postgres redis rabbitmq
```

### 3. Copiar y configurar el entorno

```bash
cp .env.example .env
```

Los valores por defecto en `.env.example` coinciden con la configuración de PostgreSQL en Docker Compose y funcionan sin ningún cambio adicional.

### 4. Ejecutar los servicios

Abre **tres terminales**:

**Terminal 1 — Auth Service:**
```bash
npm run start:auth:dev
# Watching on http://localhost:3001
```

**Terminal 2 — Hospital Core:**
```bash
npm run start:core:dev
# Watching on http://localhost:3000
```

**Terminal 3 — Notification Service (opcional):**
```bash
npm run start:notification:dev
# Worker de eventos — sin puerto HTTP
```

Ambos servicios HTTP usan TypeORM `synchronize: true` en modo desarrollo — las tablas se crean automáticamente en el primer arranque.

---

## Despliegue en AWS (CloudFormation)

El proyecto incluye infraestructura completa como código en `infra/cloudformation.yml` usando un único template **AWS CloudFormation (YAML)**. Un solo comando despliega todo en AWS.

### Opción Recomendada: Scripts Automatizados

Para desplegar rápidamente, usa los scripts incluidos en `scripts/`:

```bash
# 1. Una sola vez: Configurar prerequisites (ECR repos)
./scripts/setup-prerequisites.sh

# 2. Deploy completo (build + push + CloudFormation)
./scripts/deploy-aws.sh
# ⚠️ CloudFormation crea automáticamente los Secrets Manager:
#    - hospital/db/credentials (password aleatorio seguro)
#    - hospital/jwt/secret (token JWT aleatorio)

# 3. Verificar funcionamiento end-to-end
./scripts/test-e2e.sh

# 4. Eliminar todo de AWS (completo)
./scripts/delete-stack.sh
```

**Scripts de debugging** (`scripts/debug/`):
```bash
# Monitorear stack bloqueado
./scripts/debug/monitor-stack.sh

# Recuperación interactiva de stack problemático
./scripts/debug/recover-stack.sh

# Limpieza manual de emergencia (último recurso)
./scripts/debug/nuclear-cleanup.sh
```

**Documentación completa:** Ver `scripts/README.md` para detalles de cada script.

Los detalles de cada paso manual se explican en las secciones siguientes si necesitas mayor control o customización.

### Arquitectura en AWS

> **Nota de diseño:** PostgreSQL y Redis corren como **contenedores Docker** en la misma instancia EC2 del cluster ECS — no como servicios gestionados (RDS/ElastiCache). Esto elimina ~$26/mes en costos de infraestructura a cambio de no tener backups automáticos ni alta disponibilidad gestionada. Adecuado para el alcance de este proyecto; para producción con mayor escala, se puede migrar a RDS + ElastiCache añadiendo los recursos al template sin cambiar código.

```
Internet
    │  HTTP :80
    ▼
┌──────────────────────────────────────────┐
│        Application Load Balancer         │
│  /api/v1/auth/* → auth-service  (TG1)   │
│  /api/v1/*      → hospital-core (TG2)   │
└──────────────────┬───────────────────────┘
                   │ instancia EC2
┌──────────────────▼──────────────────────────────────────────────────┐
│                        ECS Cluster — t3.micro                       │
│                                                                     │
│  ┌────────────┐  ┌───────┐  ┌──────────────────────────────────┐   │
│  │ PostgreSQL │  │ Redis │  │  db-init (sidecar)               │   │
│  │ :5432      │  │ :6379 │  │  crea hospital_auth y sale       │   │
│  │ /data/     │  │ /data/│  └──────────────────────────────────┘   │
│  │ postgres   │  │ redis │                                         │
│  └────────────┘  └───────┘                                         │
│                                                                     │
│  ┌─────────────────┐  ┌────────────────────────────────────────┐   │
│  │  auth-service   │  │        hospital-core                   │   │
│  │  :3001          │  │        :3000                           │   │
│  │  DB→postgres    │  │  DB→postgres, Cache→redis              │   │
│  └─────────────────┘  │  EVENT_BUS_PROVIDER=sns                │   │
│                        │  APPOINTMENT_QUEUE_PROVIDER=sqs        │   │
│                        └───────┬────────────────┬───────────────┘   │
└────────────────────────────────┼────────────────┼───────────────────┘
                                 │ SNS publish    │ SQS send
                                 │                │
                                 ▼                ▼
                      ┌─────────────────┐  ┌─────────────────────┐
                      │   SNS Topic     │  │  SQS Queue          │
                      │ hospital-events │  │ appointment-        │
                      │                 │  │ requests            │
                      └────────┬────────┘  └──────────┬──────────┘
                               │                      │
                               │ subscription         │ consumer  
                               │                      │ (hospital-
                               ▼                      │  core polls)
                      ┌─────────────────┐             │
                      │  SQS Queue      │◄────────────┘
                      │ notifications   │
                      └────────┬────────┘
                               │ triggers
                               ▼
                      ┌──────────────────────┐
                      │  Lambda Function     │
                      │  notification-       │
                      │  handler             │
                      │                      │
                      │  Consume events &    │
                      │  log notifications   │
                      └──────────────────────┘

Secrets Manager: hospital/db/credentials + hospital/jwt/secret
ECR: hospital-auth, hospital-core (2 repos)
```

### Template CloudFormation

| Sección | Recursos |
|---|---|
| Network | VPC (2 AZs, subnets públicas), IGW, Route Table |
| Security Groups | ALB-SG (`:80`), ECS-SG (`:3000`, `:3001`, dynamic ports) |
| Secrets Manager | `hospital/db/credentials` (usuario + password), `hospital/jwt/secret` |
| Messaging | SNS topic `hospital-events` (hospital-core publica; sin suscriptor configurado aún) |
| ECR | `hospital-auth`, `hospital-core` (lifecycle: keep last 10) |
| IAM | ECS Execution Role, Core Task Role (SNS publish), EC2 Instance Role |
| Compute | ECS Cluster EC2, Launch Template (t3.micro), ASG (min 1), Capacity Provider |
| ALB | ALB, 2 Target Groups, HTTP Listener, 2 path-based Listener Rules |
| ECS Task | `HospitalTaskDefinition`: 5 containers (postgres, redis, db-init, auth-service, hospital-core) |
| ECS Service | `HospitalEcsService`: 1 servicio, dual ALB registration |
| CloudWatch | Log groups `/ecs/hospital/auth` + `/ecs/hospital/core` (14d retention) |

### Prerrequisitos AWS

```bash
# 1. Configurar credenciales AWS
aws configure
# O con perfil: export AWS_PROFILE=my-profile

# 2. Crear los repositorios ECR (una sola vez, antes del primer push)
aws ecr create-repository --repository-name hospital-auth --region us-east-1
aws ecr create-repository --repository-name hospital-core --region us-east-1
```

### Primer despliegue manual

```bash
# Construir y subir imágenes a ECR
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1
ECR="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"

aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $ECR

docker build -f apps/auth-service/Dockerfile -t $ECR/hospital-auth:latest .
docker push $ECR/hospital-auth:latest

docker build -f apps/hospital-core/Dockerfile -t $ECR/hospital-core:latest .
docker push $ECR/hospital-core:latest

# Desplegar el template (~5-8 min la primera vez)
aws cloudformation deploy \
  --template-file infra/cloudformation.yml \
  --stack-name hospital-system \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides ImageTag=latest
```

Al finalizar, obtener la URL del ALB:

```bash
aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs" \
  --output table
```

### Verificar el despliegue

#### 1. Obtener URL del API Gateway (ALB)

```bash
# Obtener DNS del Application Load Balancer
ALB_DNS=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?OutputKey=='AlbDnsName'].OutputValue" \
  --output text)

echo "API Base URL: http://$ALB_DNS"
```

**Endpoints disponibles:**
- Auth Service: `http://$ALB_DNS/api/v1/auth/*`
- Hospital Core: `http://$ALB_DNS/api/v1/*`
- Swagger Auth: `http://$ALB_DNS/api/v1/auth/docs`
- Swagger Core: `http://$ALB_DNS/api/v1/docs`

#### 2. Verificar Health Checks

```bash
# Health check auth-service
curl http://$ALB_DNS/api/v1/auth/health

# Health check hospital-core  
curl http://$ALB_DNS/api/v1/health

# Respuesta esperada:
# {"status":"ok"}
```

#### 3. Obtener URLs de las Colas SQS

```bash
# Listar todas las colas creadas
aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?contains(OutputKey, 'Queue')]" \
  --output table

# O individualmente:
APPOINTMENT_QUEUE=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?OutputKey=='AppointmentQueueUrl'].OutputValue" \
  --output text)

NOTIFICATION_QUEUE=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?OutputKey=='NotificationQueueUrl'].OutputValue" \
  --output text)

echo "Appointment Requests Queue: $APPOINTMENT_QUEUE"
echo "Notification Queue: $NOTIFICATION_QUEUE"
```

#### 4. Verificar Lambda de Notificaciones

```bash
# Obtener ARN de la Lambda
LAMBDA_ARN=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?OutputKey=='NotificationLambdaArn'].OutputValue" \
  --output text)

# Ver configuración de la Lambda
aws lambda get-function --function-name hospital-notification-handler

# Ver event source mapping (SQS → Lambda)
aws lambda list-event-source-mappings \
  --function-name hospital-notification-handler \
  --query "EventSourceMappings[0].{State:State,BatchSize:BatchSize,QueueArn:EventSourceArn}"
```

#### 5. Ver Logs de los Servicios

```bash
# Logs de auth-service
aws logs tail /ecs/hospital/auth --follow --region us-east-1

# Logs de hospital-core  
aws logs tail /ecs/hospital/core --follow --region us-east-1

# Logs de notification Lambda
aws logs tail /aws/lambda/hospital-notification-handler --follow --region us-east-1
```

#### 6. Verificar Estado del Servicio ECS

```bash
# Ver status del servicio
aws ecs describe-services \
  --cluster hospital-cluster \
  --services hospital-service \
  --query "services[0].{Status:status,Running:runningCount,Desired:desiredCount,Deployments:deployments[0].status}" \
  --output table

# Listar tareas corriendo
aws ecs list-tasks \
  --cluster hospital-cluster \
  --service-name hospital-service

# Ver detalles de una tarea
TASK_ARN=$(aws ecs list-tasks --cluster hospital-cluster --service-name hospital-service --query "taskArns[0]" --output text)
aws ecs describe-tasks \
  --cluster hospital-cluster \
  --tasks $TASK_ARN \
  --query "tasks[0].containers[*].{Name:name,Status:lastStatus,Health:healthStatus}"
```

#### 7. Verificar Topic SNS y Subscripciones

```bash
# Obtener ARN del topic SNS
SNS_TOPIC=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?OutputKey=='SnsTopicArn'].OutputValue" \
  --output text)

echo "SNS Topic: $SNS_TOPIC"

# Ver subscripciones al topic (debe haber 1: SNS → SQS → Lambda)
aws sns list-subscriptions-by-topic \
  --topic-arn $SNS_TOPIC \
  --query "Subscriptions[*].{Protocol:Protocol,Endpoint:Endpoint,Status:SubscriptionArn}" \
  --output table
```

#### 8. Prueba End-to-End Completa

```bash
# 1. Registrar usuario
export ALB_DNS="<paste-alb-dns-here>"

ADMIN_TOKEN=$(curl -s -X POST http://$ALB_DNS/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hospital.com",
    "password": "SecurePass123!",
    "role": "ADMIN"
  }' | jq -r '.data.accessToken')

echo "Token obtenido: ${ADMIN_TOKEN:0:20}..."

# 2. Crear paciente
PATIENT_ID=$(curl -s -X POST http://$ALB_DNS/api/v1/patients \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "idNumber": "1234567890",
    "firstName": "Carlos",
    "lastName": "Test",
    "email": "carlos@test.com",
    "phone": "3001234567",
    "address": "Calle 1",
    "city": "Bogotá"
  }' | jq -r '.data.id')

echo "Paciente creado: $PATIENT_ID"

# 3. Verificar evento PatientRegisteredEvent en logs de Lambda
sleep 5
aws logs tail /aws/lambda/hospital-notification-handler --since 1m | grep "PATIENT_WELCOME"

# 4. Crear doctor
DOCTOR=$(curl -s -X POST http://$ALB_DNS/api/v1/doctors \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "idNumber": "99887766",
    "firstName": "Ana",
    "lastName": "Doctor",
    "email": "ana@hospital.com",
    "phone": "3009876543",
    "address": "Av. Test",
    "city": "Bogotá",
    "licenseNumber": "MED-001",
    "hireDate": "2020-01-15"
  }')

# 5. Crear cita (proceso asíncrono)
REQUEST=$(curl -s -X POST http://$ALB_DNS/api/v1/appointments \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "patientIdNumber": "1234567890",
    "doctorIdNumber": "99887766",
    "appointmentDate": "2026-05-01T10:00:00.000Z"
  }')

REQUEST_ID=$(echo $REQUEST | jq -r '.data.id')
echo "Request ID: $REQUEST_ID (status: PENDING)"

# 6. Polling hasta que complete (máximo 30s)
for i in {1..10}; do
  STATUS=$(curl -s http://$ALB_DNS/api/v1/appointments/requests/$REQUEST_ID \
    -H "Authorization: Bearer $ADMIN_TOKEN" | jq -r '.data.status')
  echo "Intento $i: Status = $STATUS"
  
  if [ "$STATUS" = "COMPLETED" ] || [ "$STATUS" = "FAILED" ]; then
    break
  fi
  sleep 3
done

# 7. Obtener appointment ID
APPT_ID=$(curl -s http://$ALB_DNS/api/v1/appointments/requests/$REQUEST_ID \
  -H "Authorization: Bearer $ADMIN_TOKEN" | jq -r '.data.appointmentId')

echo "Appointment creado: $APPT_ID"

# 8. Verificar eventos en Lambda (debe haber AppointmentCreatedEvent y AppointmentRequestProcessedEvent)
sleep 3
aws logs tail /aws/lambda/hospital-notification-handler --since 1m | grep "APPOINTMENT"
```

### CI/CD con GitHub Actions

Cada push a `main` ejecuta `.github/workflows/deploy.yml`:

```
push to main
    │
    ▼
 Job 1: test
    Checkout código
    Setup Node.js 20
    npm ci
    npm run test:ci (294 pruebas con cobertura)
    Upload coverage to Codecov
    │
    ▼  (solo si test pasa)
 Job 2: deploy
    Checkout código
    Configura AWS credentials vía OIDC (sin access keys estáticos)
    Login to ECR
    │
    ├─ Build + push hospital-auth:latest → ECR
    ├─ Build + push hospital-core:latest → ECR  
    └─ Build + push hospital-notification:latest → ECR (Lambda)
    │
    Deploy CloudFormation stack (crea/actualiza recursos)
    Force ECS service deployment (pull latest images)
    Wait for services stable
    Show deployment outputs (ALB DNS, queues, Lambda ARN)
```

**Prerequisito: Crear IAM Role con OIDC para GitHub Actions**

Este rol permite a GitHub Actions autenticarse sin usar access keys estáticos:

```bash
# Nota: Esto solo se hace UNA VEZ, antes del primer despliegue automático

# 1. Crear OIDC provider para GitHub (si no existe)
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1

# 2. Crear el rol (reemplaza YOUR_GITHUB_USER con tu usuario/org de GitHub)
cat > trust-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::424006471427:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:YOUR_GITHUB_USER/hospital-system:ref:refs/heads/main"
        }
      }
    }
  ]
}
EOF

aws iam create-role \
  --role-name GitHubActionsDeployRole \
  --assume-role-policy-document file://trust-policy.json

# 3. Adjuntar permisos necesarios
cat > deploy-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudformation:*",
        "ecr:*",
        "ecs:*",
        "ec2:*",
        "elasticloadbalancing:*",
        "logs:*",
        "iam:*",
        "secretsmanager:*",
        "sns:*",
        "sqs:*",
        "lambda:*",
        "ssm:GetParameter"
      ],
      "Resource": "*"
    }
  ]
}
EOF

aws iam put-role-policy \
  --role-name GitHubActionsDeployRole \
  --policy-name DeployPermissions \
  --policy-document file://deploy-policy.json

echo "Rol creado: arn:aws:iam::424006471427:role/GitHubActionsDeployRole"
```

**IMPORTANTE**: Reemplaza `YOUR_GITHUB_USER` en la trust policy con tu usuario/organización real de GitHub.

Una vez creado el rol, el workflow ya está configurado para usarlo (ver línea `role-to-assume` en `.github/workflows/deploy.yml`).

### Costos estimados (us-east-1)

| Servicio | Config | Mensual |
|---|---|---|
| EC2 (host ECS + todos los contenedores) | t3.micro | ~$8.50 |
| ALB | base rate | ~$16 |
| Secrets Manager | 2 secretos + API calls | ~$0.80 |
| ECR + CloudWatch | mínimo | ~$1 |
| SNS | bajo tráfico | ~$0 |
| **Total** | | **~$26** |
| **Con Free Tier (12 meses)** | EC2 gratis | **~$17.80** |

> Sin NAT Gateway: EC2/ECS en subnets públicas ahorra ~$32/mes. Adecuado para entrega de proyecto.

> **Trade-off datos:** Los datos de PostgreSQL y Redis persisten en volúmenes del host EC2 (`/data/postgres`, `/data/redis`) entre reinicios de contenedor, pero se pierden si el ASG reemplaza la instancia EC2. Para mayor durabilidad: adjuntar un volumen EBS o migrar a RDS.

---

## Variables de Entorno

Copia `.env.example` a `.env` y ajusta según sea necesario.

| Variable | Valor por defecto | Descripción |
|---|---|---|
| `NODE_ENV` | `development` | `development` o `production` |
| `JWT_SECRET` | `hospital-super-secret...` | **Cambiar en producción** |
| `JWT_EXPIRES_IN` | `24h` | Expiración del token (ej. `1h`, `7d`) |
| `AUTH_PORT` | `3001` | Puerto del auth-service |
| `CORE_PORT` | `3000` | Puerto del hospital-core |
| `DB_HOST` | `localhost` | Host de PostgreSQL |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `DB_USER` | `hospital_user` | Usuario de PostgreSQL |
| `DB_PASS` | `hospital_pass` | Contraseña de PostgreSQL |
| `DB_NAME` | `hospital_core` | Nombre de la base de datos para hospital-core |
| `AUTH_DB_NAME` | `hospital_auth` | Nombre de la base de datos para auth-service |
| `REDIS_URL` | `redis://localhost:6379` | URL de conexión a Redis (ioredis) |
| `EVENT_BUS_PROVIDER` | `rabbitmq` | `rabbitmq` (local dev) o `sns` (AWS producción) |
| `RABBITMQ_URL` | `amqp://hospital_user:hospital_pass@localhost:5672` | URL de RabbitMQ — solo cuando `EVENT_BUS_PROVIDER=rabbitmq` |
| `SNS_TOPIC_ARN` | _(vacío)_ | ARN del topic SNS — solo cuando `EVENT_BUS_PROVIDER=sns` |
| `APPOINTMENT_QUEUE_PROVIDER` | `rabbitmq` | `rabbitmq` (local dev) o `sqs` (AWS producción) |
| `APPOINTMENT_QUEUE_URL` | _(vacío)_ | URL de la cola SQS — solo cuando `APPOINTMENT_QUEUE_PROVIDER=sqs` |

> **Nota:** Al ejecutar mediante Docker Compose, `DB_HOST`, `REDIS_URL` y `RABBITMQ_URL` se inyectan automáticamente desde el `docker-compose.yml` usando los nombres de servicio internos. El archivo `.env` solo se usa para desarrollo local.

---

## Documentación de la API

La interfaz Swagger UI está disponible cuando los servicios están en ejecución:

- **Hospital Core:** `http://localhost:3000/api/v1/docs`
- **Auth Service:** `http://localhost:3001/api/v1/docs`

### Flujo típico para probar con Swagger:

**Paso 1 — Registrar un usuario** (`auth-service`):
```
POST /api/v1/auth/register
{
  "email": "admin@hospital.com",
  "password": "SecurePass123!",
  "role": "ADMIN"
}
```

**Paso 2 — Iniciar sesión y copiar el token**:
```
POST /api/v1/auth/login
→ returns { "accessToken": "eyJ..." }
```

**Paso 3 — Autorizar en Swagger UI:**
Haz clic en el botón 🔒 **Authorize** en Swagger y pega el token.

**Paso 4 — Usar la API** (hospital-core en el puerto 3000).

### Resumen de Endpoints

#### Auth Service (`localhost:3001`)

| Método | Ruta | Descripción | Auth |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Registrar nuevo usuario | Público |
| POST | `/api/v1/auth/login` | Iniciar sesión, recibir JWT | Público |
| GET | `/api/v1/auth/me` | Información del usuario actual | Bearer |

#### Hospital Core (`localhost:3000`)

**Pacientes**

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| POST | `/api/v1/patients` | ADMIN, RECEPTIONIST | Crear paciente (idempotente) |
| GET | `/api/v1/patients` | Todos | Listar pacientes (paginado) |
| GET | `/api/v1/patients/:id` | Todos | Obtener por UUID |
| GET | `/api/v1/patients/by-id-number/:idNumber` | Todos | Obtener por número de cédula |
| PATCH | `/api/v1/patients/:id` | ADMIN, RECEPTIONIST | Actualizar paciente |
| DELETE | `/api/v1/patients/:id` | ADMIN | Eliminar paciente |

**Médicos**

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| POST | `/api/v1/doctors` | ADMIN | Crear médico (idempotente) |
| GET | `/api/v1/doctors` | Todos | Listar médicos (paginado) |
| GET | `/api/v1/doctors/available?date=YYYY-MM-DD | Todos | Médicos sin citas en esa fecha |
| GET | `/api/v1/doctors/:id` | Todos | Obtener por UUID |
| GET | `/api/v1/doctors/by-id-number/:idNumber` | Todos | Obtener por número de cédula |
| PATCH | `/api/v1/doctors/:id` | ADMIN | Actualizar médico |
| DELETE | `/api/v1/doctors/:id` | ADMIN | Eliminar médico |

**Citas**

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| POST | `/api/v1/appointments` | ADMIN, RECEPTIONIST | Solicitar cita — responde **202 Accepted** con `requestId` |
| GET | `/api/v1/appointments/requests/:requestId` | ADMIN, RECEPTIONIST | Consultar estado de la solicitud (`PENDING` / `COMPLETED` / `FAILED`) |
| GET | `/api/v1/appointments` | Todos | Listar todas (paginado) |
| GET | `/api/v1/appointments/:id` | Todos | Obtener por UUID |
| GET | `/api/v1/appointments/by-patient/:idNumber` | Todos | Por cédula del paciente |
| GET | `/api/v1/appointments/by-date?date=YYYY-MM-DD` | Todos | Por fecha |
| PATCH | `/api/v1/appointments/:id/status` | ADMIN, DOCTOR | Actualizar estado (`ASISTIO` / `NO_ASISTIO`) |
| POST | `/api/v1/appointments/:id/medical-orders` | ADMIN, DOCTOR | Agregar orden médica |
| GET | `/api/v1/appointments/:id/medical-orders` | Todos | Listar órdenes médicas |
| DELETE | `/api/v1/appointments/:id` | ADMIN | Eliminar cita |

---

## Autenticación y Roles

Todos los endpoints de `hospital-core` requieren un JWT Bearer válido. El token es emitido por `auth-service` y validado de forma independiente por `hospital-core` usando el `JWT_SECRET` compartido.

### Roles

| Rol | Descripción |
|---|---|
| `ADMIN` | Acceso total a todos los endpoints |
| `DOCTOR` | Acceso de lectura + puede actualizar el estado y agregar órdenes médicas únicamente en sus **propias** citas. ADMIN puede realizar estas mismas acciones en cualquier cita. |
| `RECEPTIONIST` | Puede crear/actualizar pacientes, programar citas, leer todo |

### Formato de Respuesta de Error

Todos los errores devuelven una estructura consistente:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Patient with identifier 'uuid-x' was not found"
  },
  "timestamp": "2026-04-13T10:00:00.000Z",
  "path": "/api/v1/patients/uuid-x"
}
```

### Formato de Respuesta Exitosa

```json
{
  "success": true,
  "data": { ... },
  "timestamp": "2026-04-13T10:00:00.000Z"
}
```

---

## Pruebas con cURL

Los ejemplos a continuación cubren el flujo completo de extremo a extremo. Ejécualos en orden luego de iniciar el proyecto con `docker compose up -d`.

### 1. Verificación de estado

```bash
curl http://localhost:3001/api/v1/health
curl http://localhost:3000/api/v1/health
```

Respuesta esperada:
```json
{ "success": true, "data": { "status": "ok", "service": "auth-service" } }
```

---

### 2. Registrar usuarios

**Registrar un ADMIN:**
```bash
curl -s -X POST http://localhost:3001/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hospital.com",
    "password": "SecurePass123!",
    "role": "ADMIN"
  }'
```

**Registrar un RECEPTIONIST:**
```bash
curl -s -X POST http://localhost:3001/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "recep@hospital.com",
    "password": "SecurePass123!",
    "role": "RECEPTIONIST"
  }'
```

**Registrar un DOCTOR:**
```bash
curl -s -X POST http://localhost:3001/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "doctor@hospital.com",
    "password": "SecurePass123!",
    "role": "DOCTOR"
  }'
```

Cada respuesta incluye un `accessToken`. Cópialo para las siguientes solicitudes.

---

### 3. Iniciar sesión

```bash
curl -s -X POST http://localhost:3001/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hospital.com",
    "password": "SecurePass123!"
  }'
```

Guardar el token:
```bash
export TOKEN="<paste accessToken here>"
```

---

### 4. Información del usuario actual

```bash
curl -s http://localhost:3001/api/v1/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

---

### 5. Crear un paciente

```bash
curl -s -X POST http://localhost:3000/api/v1/patients \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "idNumber": "1234567890",
    "firstName": "Carlos",
    "lastName": "Gomez",
    "email": "carlos@test.com",
    "phone": "3001234567",
    "address": "Calle 1 #2-3",
    "city": "Bogotá"
  }'
```

> **Idempotente:** enviar el mismo `idNumber` por segunda vez devuelve el paciente existente — no se crea un duplicado.

---

### 6. Crear un médico

```bash
curl -s -X POST http://localhost:3000/api/v1/doctors \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "idNumber": "99887766",
    "firstName": "Ana",
    "lastName": "López",
    "email": "ana@hospital.com",
    "phone": "3009876543",
    "address": "Av. El Dorado #68C-61",
    "city": "Bogotá",
    "licenseNumber": "MED-001",
    "hireDate": "2020-01-15"
  }'
```

---

### 7. Solicitar una cita (flujo async 202)

Las citas se solicitan con **números de cédula**. El endpoint responde **202 Accepted** inmediatamente con un `requestId` — la reserva real ocurre en segundo plano con bloqueo pesimista.

```bash
curl -s -X POST http://localhost:3000/api/v1/appointments \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "patientIdNumber": "1234567890",
    "doctorIdNumber": "99887766",
    "appointmentDate": "2026-05-01T10:00:00.000Z"
  }'
```

Respuesta (`202 Accepted`):
```json
{
  "success": true,
  "data": {
    "id": "<request-uuid>",
    "status": "PENDING",
    "patientIdNumber": "1234567890",
    "doctorIdNumber": "99887766",
    "appointmentDate": "2026-05-01T10:00:00.000Z",
    "requestedBy": "<user-uuid>",
    "requestedByRole": "ADMIN",
    "createdAt": "2026-05-01T09:00:00.000Z"
  }
}
```

Guarda el `requestId`:
```bash
export REQUEST_ID="<paste id here>"
```

**Verificar el resultado (polling):**
```bash
curl -s "http://localhost:3000/api/v1/appointments/requests/$REQUEST_ID" \
  -H "Authorization: Bearer $TOKEN"
```

Respuesta cuando se completó (`status: COMPLETED`):
```json
{
  "success": true,
  "data": {
    "id": "<request-uuid>",
    "status": "COMPLETED",
    "appointmentId": "<appointment-uuid>",
    "processedAt": "2026-05-01T09:00:02.000Z"
  }
}
```

Si el médico ya tiene cita en ese horario (`status: FAILED`):
```json
{
  "success": true,
  "data": {
    "id": "<request-uuid>",
    "status": "FAILED",
    "failureReason": "Doctor already has an appointment at this time"
  }
}
```

Guarda el UUID de la cita cuando esté `COMPLETED`:
```bash
export APPT_ID="<paste appointmentId here>"
```

---

### 8. Actualizar el estado de la cita

Solo `ASISTIO` (asistió) y `NO_ASISTIO` (no asistió) son valores válidos. Un ADMIN puede actualizar cualquier cita; un DOCTOR solo puede actualizar las suyas.

```bash
curl -s -X PATCH "http://localhost:3000/api/v1/appointments/$APPT_ID/status" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{ "status": "ASISTIO" }'
```

---

### 9. Agregar una orden médica

```bash
curl -s -X POST "http://localhost:3000/api/v1/appointments/$APPT_ID/medical-orders" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "description": "Complete blood count",
    "expiryDate": "2026-05-15",
    "specialty": "Hematology"
  }'
```

---

### 10. Paginación

```bash
# Page 1, 5 records per page
curl -s "http://localhost:3000/api/v1/patients?page=1&limit=5" \
  -H "Authorization: Bearer $TOKEN"

# Filter appointments by patient national ID
curl -s "http://localhost:3000/api/v1/appointments/by-patient/1234567890" \
  -H "Authorization: Bearer $TOKEN"

# Filter appointments by date
curl -s "http://localhost:3000/api/v1/appointments/by-date?date=2026-05-01" \
  -H "Authorization: Bearer $TOKEN"

# Available doctors on a specific date
curl -s "http://localhost:3000/api/v1/doctors/available?date=2026-05-01" \
  -H "Authorization: Bearer $TOKEN"
```

> El parámetro `limit` tiene un máximo de **100** en el servidor, sin importar el valor enviado.

---

### 11. RBAC — verificar control de acceso

Verifica que un RECEPTIONIST no pueda eliminar un paciente (solo ADMIN puede):

```bash
# Login as RECEPTIONIST and save token
export RECEP_TOKEN="<receptionist accessToken>"

# This must return 403 Forbidden
curl -s -X DELETE "http://localhost:3000/api/v1/patients/<patient-uuid>" \
  -H "Authorization: Bearer $RECEP_TOKEN"
```

Esperado:
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Access denied. Required roles: ADMIN"
  }
}
```

---

### 12. Manejo de conflictos (idempotencia)

Intentar registrar el mismo correo dos veces devuelve `409 CONFLICT`:

```bash
curl -s -X POST http://localhost:3001/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@hospital.com",
    "password": "AnotherPass123!",
    "role": "ADMIN"
  }'
```

Esperado:
```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "User with email 'admin@hospital.com' already exists"
  }
}
```

---

## Ejecución de Pruebas

```bash
# Run all tests
npm test

# Run with coverage report
npm run test:cov

# Watch mode (during development)
npm run test:watch

# CI mode (no watch, exits after run)
npm run test:ci
```

Cobertura actual: **~98% sentencias / líneas**, **100% ramas** (umbral: 80%, 294 pruebas en 44 suites).

Las pruebas siguen **TDD** — los specs fueron escritos antes de la implementación para todos los handlers, value objects, entidades, repositorios, controladores, guards y filtros.

---

## Estructura del Proyecto

```
hospital-system/
├── apps/
│   ├── auth-service/              # Authentication microservice (port 3001)
│   │   └── src/
│   │       ├── domain/            # User entity, repository interface
│   │       ├── application/       # RegisterUser + LoginUser commands & handlers
│   │       └── infrastructure/    # TypeORM repo, controller, JWT strategy
│   │
│   ├── hospital-core/             # Core domain microservice (port 3000)
│   │   └── src/
│   │       ├── patients/          # Patient CRUD module
│   │       ├── doctors/           # Doctor CRUD + availability module (cache-aside)
│   │       ├── appointments/      # Appointment + medical orders module (event bus)
│   │       └── shared/            # JWT strategy, guards, cache token
│   │
│   └── notification-service/      # Event consumer (local: RabbitMQ worker | AWS: Lambda)
│       └── src/
│           ├── consumers/         # AppointmentCreatedConsumer, PatientRegisteredConsumer,
│           │                      # AppointmentRequestProcessedConsumer
│           ├── services/          # NotificationLogger (extensible a SES/Twilio)
│           ├── rabbitmq/          # RabbitMqConsumerService (ack/nack, DLX) — local dev
│           └── lambda.ts          # Lambda handler para AWS (SQSEvent)
│
├── libs/
│   └── shared/                    # Código compartido entre todos los servicios
│       └── src/
│           ├── decorators/        # @Roles(), @CurrentUser()
│           ├── exceptions/        # Domain exceptions (NotFound, Conflict, etc.)
│           ├── filters/           # DomainExceptionFilter (global error handler)
│           ├── interceptors/      # ResponseInterceptor (wraps all responses)
│           ├── interfaces/        # IEventBus, ApiResponse, Pagination types
│           ├── events/            # AppointmentCreatedEvent, PatientRegisteredEvent,
│           │                      # AppointmentRequestProcessedEvent
│           ├── event-bus/
│           │   ├── rabbitmq-event-bus.service.ts      # IEventBus impl con amqplib
│           │   ├── sns-event-bus.service.ts           # IEventBus impl con AWS SNS SDK
│           │   ├── rabbitmq-appointment-queue.service.ts  # IAppointmentRequestQueue (RabbitMQ)
│           │   └── sqs-appointment-queue.service.ts       # IAppointmentRequestQueue (AWS SQS)
│           └── cache/             # RedisCacheService (ioredis wrapper)
│
├── infra/                         # AWS CloudFormation — Infraestructura como Código
│   └── cloudformation.yml         # Template único: VPC, ALB, ECS (5 contenedores), Secrets
│
├── .github/
│   └── workflows/
│       └── deploy.yml             # CI/CD: test → ECR push → cloudformation deploy
│
├── nginx/
│   └── nginx.conf                 # API Gateway local: routing + rate limiting
│
├── scripts/
│   ├── create-multiple-db.sh      # PostgreSQL init: crea ambas bases de datos (local)
│   ├── setup-prerequisites.sh     # Setup AWS prerequisites (ECR repos, IAM hints)
│   ├── deploy-aws.sh              # Despliegue completo a AWS (build, push, deploy)
│   ├── recover-stack.sh           # Recovery tool para stacks bloqueados
│   └── test-e2e.sh                # Test end-to-end automático en AWS
│
├── apps/auth-service/Dockerfile
├── apps/hospital-core/Dockerfile
├── apps/notification-service/Dockerfile
├── apps/notification-service/Dockerfile.lambda    # Lambda-specific multi-stage build
├── docker-compose.yml             # Entorno completo local (7 servicios)
├── .env.example
└── README.md
```

---

## Decisiones de Diseño Clave

### Arquitectura Hexagonal
Las entidades de dominio (`Patient`, `Doctor`, `Appointment`) no tienen dependencias de framework. Las entidades de TypeORM viven exclusivamente en la capa de infraestructura y se mapean hacia/desde las entidades de dominio en el repositorio. Esto significa que el dominio puede probarse sin base de datos y sobrevivir cambios de framework.

### CQRS con NestJS
Cada operación es un `Command` o `Query` con nombre y un `Handler` dedicado. Esto hace que cada unidad sea trivialmente testeable en aislamiento — simular el puerto del repositorio es la única dependencia necesaria.

### Creación Idempotente
`POST /patients` y `POST /doctors` son idempotentes por número de cédula. Si el mismo paciente se envía dos veces (ej. reintento de red), se devuelve el registro existente en lugar de crear un duplicado. La unicidad del correo se valida por separado.

### Seguridad en Paginación
Todos los endpoints de listado aplican un límite máximo en el servidor para el parámetro `limit` (`1 ≤ limit ≤ 100`, `page ≥ 1`). Los clientes no pueden forzar un escaneo completo de la tabla enviando un valor de límite arbitrariamente grande.

### Creación Asíncrona de Citas (202 + cola + polling)
El endpoint `POST /appointments` responde **202 Accepted** de forma inmediata con un `requestId` en estado `PENDING`. El procesamiento real ocurre en segundo plano:

```
HTTP POST /appointments
       │ 202 Accepted { requestId, status: PENDING }
       ▼
 RequestAppointmentHandler  ──saves──►  appointment_requests (DB)
       │ enqueue(requestId)
       ▼
 RabbitMQ / SQS queue  ──consume──►  AppointmentRequestConsumer
       │                                       │
       │                          ProcessAppointmentRequestHandler
       │                            ├── SELECT FOR UPDATE (lock)
       │                            ├── crea appointment (DB)
       │                            ├── marca request COMPLETED / FAILED
       │                            └── publica AppointmentRequestProcessedEvent
       ▼
GET /appointments/requests/:requestId  →  { status: COMPLETED, appointmentId }
```

**¿Por qué async?** La operación de reserva incluye un bloqueo pesimista (`SELECT FOR UPDATE`) que puede tardar hasta cientos de ms bajo alta concurrencia. Retornar 202 libera el hilo HTTP inmediatamente, evita timeouts en el cliente y permite reintentos seguros.

**Confirmación del resultado:** el cliente puede confirmar la asignación de dos formas:
1. **Polling** — `GET /appointments/requests/:requestId` hasta que `status !== 'PENDING'`
2. **Notificación push** — `notification-service` consume el evento `appointment.request.processed` y puede enviar email/SMS al paciente con el resultado

### Bloqueo Pesimista para Citas
`ProcessAppointmentRequestHandler` usa `DataSource.transaction()` con `SELECT FOR UPDATE` sobre la fila del médico. Si dos mensajes llegan simultáneamente intentando reservar al mismo médico a la misma hora, uno espera a nivel de base de datos y el segundo detecta el conflicto — eliminando por completo la condición de carrera. El worker es idempotente: si el `requestId` ya está en estado `COMPLETED` o `FAILED`, el procesamiento se omite sin error.

### Dos Bases de Datos, Una Instancia de PostgreSQL
`hospital_auth` y `hospital_core` son bases de datos separadas en el mismo contenedor de PostgreSQL. Esto respeta el límite del bounded context manteniendo los costos en cero para el despliegue inicial.

### Secreto JWT Compartido
Ambos servicios comparten `JWT_SECRET`. `auth-service` emite los tokens; `hospital-core` los valida de forma independiente sin llamar a `auth-service`. Al migrar a AWS Cognito, solo el `JwtStrategy` de `hospital-core` necesita cambiar.

### Privilegio de Bypass para ADMIN
El rol `DOCTOR` solo puede actualizar el estado o agregar órdenes médicas en las citas que le están asignadas. El rol `ADMIN` omite esta verificación de propiedad y puede modificar cualquier cita. El `requestingUserRole` se transmite a través del comando CQRS para que el handler pueda tomar esta decisión sin una consulta adicional a la base de datos.

### API Gateway con Nginx
Nginx actúa como punto único de entrada en el puerto 80. Rutea `/api/v1/auth/*` al auth-service y `/api/v1/*` al hospital-core usando bloques `upstream`. Define dos zonas de rate limiting con `limit_req_zone`: `auth_zone` (5 req/min para login/register) y `api_zone` (30 req/s para el resto). Las peticiones que exceden el burst retornan 429 inmediatamente.

### Rate Limiting en dos capas
El throttling opera en dos capas independientes: Nginx (por IP, primera capa) y `@nestjs/throttler` dentro de cada servicio NestJS (segunda capa). El `ThrottlerGuard` se registra globalmente como `APP_GUARD` en ambos módulos. Los endpoints de autenticación tienen límites más estrictos: 5 req/60s en login, 10 req/60s en register — protección específica contra fuerza bruta.

### Cache-Aside con Redis
`GetAvailableDoctorsHandler` y `ListDoctorsHandler` implementan el patrón cache-aside: primero consultan Redis con clave estructurada (`doctors:available:{date}`, TTL 60s; `doctors:list:{page}:{limit}`, TTL 120s) y solo ejecutan la query de PostgreSQL en caso de miss. `UpdateDoctorHandler` y `DeleteDoctorHandler` invalidan el cache con `delByPattern('doctors:*')` tras mutations. Todos los métodos de cache son silenciosos — un fallo de Redis nunca bloquea la respuesta al cliente.

### Event Bus con RabbitMQ (fire-and-forget)
`RabbitMqEventBus` implementa `IEventBus` y publica en el topic exchange `hospital.events`. `CreateAppointmentHandler` y `CreatePatientHandler` publican el evento después de persistir la entidad usando `.catch()` — si RabbitMQ no está disponible, la operación de dominio no falla. La cola `notification.queue` tiene Dead Letter Exchange (`hospital.events.dlx`) para reintentos automáticos. Los handlers inyectan `IEventBus` con `@Optional()`, lo que permite que los servicios arranquen sin RabbitMQ en desarrollo.

### Notification Service (worker puro)
`notification-service` es un proceso NestJS sin HTTP. `RabbitMqConsumerService` se suscribe a `notification.queue`, deserializa el `routingKey` y despacha al `IEventConsumer` correspondiente. Cada consumer (`AppointmentCreatedConsumer`, `PatientRegisteredConsumer`) llama a `NotificationLogger`, que actualmente registra un log estructurado con la información del evento. Para producción, se reemplaza `NotificationLogger` por llamadas a AWS SES (email) o Twilio (SMS) sin cambiar la interfaz del consumer.

### IaC con CloudFormation y proveedores duales (Event Bus + Cola de citas)
El proyecto usa el patrón de **provider dual** en dos interfaces:

| Interfaz | Local (`rabbitmq`) | AWS |
|---|---|---|
| `IEventBus` | `RabbitMqEventBus` (`EVENT_BUS_PROVIDER=rabbitmq`) | `SnsEventBus` (`EVENT_BUS_PROVIDER=sns`) |
| `IAppointmentRequestQueue` | `RabbitMqAppointmentQueue` (`APPOINTMENT_QUEUE_PROVIDER=rabbitmq`) | `SqsAppointmentQueue` (`APPOINTMENT_QUEUE_PROVIDER=sqs`) |

`hospital-core.module.ts` selecciona la implementación en el factory del provider via env var — transparente para todos los handlers. El dev local no requiere ningún cambio.

La infraestructura AWS se define en un único template CloudFormation YAML (`infra/cloudformation.yml`). El pipeline de GitHub Actions (`.github/workflows/deploy.yml`) corre las 294 pruebas, construye las imágenes Docker, las sube a ECR y ejecuta `aws cloudformation deploy` en cada push a `main` usando credenciales OIDC (sin access keys estáticos almacenados en GitHub Secrets).

### PostgreSQL y Redis como contenedores en ECS
En el despliegue AWS, PostgreSQL 16 y Redis 7 corren como contenedores Docker dentro de la misma tarea ECS — no como servicios gestionados (RDS/ElastiCache). Esta decisión reduce el costo mensual en ~$26 (eliminando RDS db.t3.micro ≈ $13 y ElastiCache cache.t3.micro ≈ $13).

La tarea ECS `hospital-hospital` contiene 5 contenedores con orden de arranque garantizado:
1. `postgres` — inicia primero; health check `pg_isready` antes de continuar
2. `redis` — inicia en paralelo con postgres
3. `db-init` — espera a que postgres sea HEALTHY; crea la base de datos `hospital_auth` de forma idempotente via `psql` y luego termina (`Essential: false`)
4. `auth-service` + `hospital-core` — esperan a que `db-init` termine con SUCCESS

Los datos persisten en volúmenes del host EC2 (`/data/postgres`, `/data/redis`). **Importante:** los datos se pierden si el ASG reemplaza la instancia EC2 (por escalado o fallo). Para mayor durabilidad en producción, adjuntar un volumen EBS o migrar a RDS.

---

## Notas de Implementación y Despliegue

### Cambios de Código Realizados (FASE 0)

#### 1. SQS Consumer para Citas Asíncronas

**Archivo:** `apps/hospital-core/src/appointments/infrastructure/queue/sqs-appointment-consumer.service.ts`

**Implementación:** Consumer que hace long polling de SQS (20ms) y procesa mensajes en batches de 10. Usa `ProcessAppointmentRequestHandler.process()` para procesar cada request.

```typescript
// Key configuration
private async startPolling() {
  const params = {
    QueueUrl: this.queueUrl,
    MaxNumberOfMessages: 10,
    WaitTimeSeconds: 20,  // Long polling
    VisibilityTimeout: 300  // 5 minutes
  };
}
```

**Importante:** El método del handler es `process(requestId: string)`, no `handle()`. Este error causó un fallo de compilación TypeScript inicial.

#### 2. Lambda Dockerfile Multi-Stage

**Archivo:** `apps/notification-service/Dockerfile.lambda`

**Requisito crítico:** Lambda requiere imágenes **single-platform** (`linux/amd64`) sin attestations. Construir con:

```bash
docker buildx build --platform linux/amd64 \
  --provenance=false --sbom=false \
  -f apps/notification-service/Dockerfile.lambda \
  -t $ECR/hospital-notification:latest .
```

**Error común:** Buildx genera manifests multi-arch por defecto que fallan con `"image manifest media type not supported"`.

#### 3. DB_SYNCHRONIZE Environment Variable

**Problema:** TypeORM `synchronize: config.get('NODE_ENV') !== 'production'` previene la creación de tablas en producción, causando `"relation 'users' does not exist"`.

**Solución:** Variable de entorno explícita para control manual.

**Archivos modificados:**
- `apps/auth-service/src/auth-service.module.ts` (línea 38)
- `apps/hospital-core/src/hospital-core.module.ts` (línea 99)

```typescript
// Antes:
synchronize: config.get('NODE_ENV') !== 'production'

// Después:
synchronize: config.get('DB_SYNCHRONIZE', 'false') === 'true'
```

**CloudFormation:** Agregar a las variables de entorno del container:

```yaml
- Name: DB_SYNCHRONIZE
  Value: 'true'
```

**Crítico:** Valor debe ser string `'true'`, no booleano. Después del primer despliegue exitoso, cambiar a `'false'` y usar migraciones.

#### 4. Auth Health Controller Path

**Archivo:** `apps/auth-service/src/infrastructure/http/health.controller.ts` (línea 5)

**Problema:** ALB listener rule `/api/v1/auth/*` no enrutaba a `/health`.

```typescript
// Antes:
@Controller('health')  // Genera /health

// Después:
@Controller('auth/health')  // Genera /auth/health → matchea /api/v1/auth/health
```

**Testing:**
```bash
curl http://$ALB_DNS/api/v1/auth/health
# Debe retornar {"status":"ok","service":"auth-service"}
```

#### 5. db-init Container Fix

**Archivo:** `infra/cloudformation.yml` - db-init container environment

**Problema:** `psql` sin `PGDATABASE` intentaba conectar a `hospital_user` database (no existe).

**Solución:**

```yaml
Environment:
  - Name: PGDATABASE
    Value: postgres  # Conecta al default database
  - Name: PGHOST
    Value: localhost
  - Name: PGUSER
    ValueFrom: !Sub '${DbSecret}:username::'
  - Name: PGPASSWORD
    ValueFrom: !Sub '${DbSecret}:password::'
```

**Script mejorado:**

```yaml
Command:
  - /bin/sh
  - -c
  - |
    echo "Esperando a que PostgreSQL esté listo..."
    until pg_isready -h localhost -U $PGUSER; do sleep 2; done
    echo "Creando base de datos hospital_auth si no existe..."
    psql -h localhost -U $PGUSER -d $PGDATABASE -tc \
      "SELECT 1 FROM pg_database WHERE datname='hospital_auth'" | grep -q 1 || \
      psql -h localhost -U $PGUSER -d $PGDATABASE -c "CREATE DATABASE hospital_auth"
    echo "Base de datos hospital_auth verificada/creada exitosamente"
```

### Cambios en Proceso de Despliegue

#### Prerequisitos AWS Adicionales

**1. IAM Policy Completa**

**Archivo:** `infra/cloudformation-deployment-policy.json` (111 líneas)

Usuario de despliegue requiere permisos completos en 13 servicios:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CloudFormationFullAccess",
      "Effect": "Allow",
      "Action": "cloudformation:*",
      "Resource": "*"
    },
    {
      "Sid": "EC2FullAccess",
      "Effect": "Allow",
      "Action": "ec2:*",
      "Resource": "*"
    },
    // ... 11 more services (ECS, IAM, Secrets Manager, Logs, SNS, SQS, Lambda, ELB, Auto Scaling, SSM, ECR)
  ]
}
```

**Aplicar manualmente:**

```bash
# 1. Crea el usuario si no existe
aws iam create-user --user-name cloudformation-deploy-user

# 2. Crea la policy
aws iam create-policy \
  --policy-name CloudFormationDeploymentPolicy \
  --policy-document file://infra/cloudformation-deployment-policy.json

# 3. Adjunta al usuario
aws iam attach-user-policy \
  --user-name cloudformation-deploy-user \
  --policy-arn arn:aws:iam::ACCOUNT_ID:policy/CloudFormationDeploymentPolicy

# 4. Crea access key
aws iam create-access-key --user-name cloudformation-deploy-user
```

**2. ECR Repositories (Bootstrap Infrastructure)**

**Importante:** Los repositorios ECR deben crearse **antes** de CloudFormation, no como parte del template.

```bash
aws ecr create-repository --repository-name hospital-auth --region us-east-1
aws ecr create-repository --repository-name hospital-core --region us-east-1
aws ecr create-repository --repository-name hospital-notification --region us-east-1
```

**Razón:** Patrón de bootstrap infrastructure. Si ECR está en el template, CloudFormation falla al intentar pushear imágenes a repos que aún no existen (chicken-and-egg problem).

**3. Agregar Lambda Notification Repository**

```bash
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1
ECR="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"

aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $ECR

# Build Lambda con flags específicos
docker buildx build --platform linux/amd64 --output type=docker --provenance=false --sbom=false \
  -f apps/notification-service/Dockerfile.lambda \
  -t $ECR/hospital-notification:latest .

docker push $ECR/hospital-notification:latest
```

#### Actualizar CloudFormation Template

**Cambios críticos en `infra/cloudformation.yml`:**

1. **Remover recursos ECR** (si estaban en el template)
2. **Agregar SQS + Lambda resources** (~350 líneas - ya completado)
3. **Agregar DB_SYNCHRONIZE a task definition:**

```yaml
# Auth service container
- Name: DB_SYNCHRONIZE
  Value: 'true'  # String, no boolean

# Hospital core container  
- Name: DB_SYNCHRONIZE
  Value: 'true'
```

4. **db-init con PGDATABASE:** (ver código arriba)

#### Limitaciones de Memoria (t3.micro)

**Problema:** t3.micro (1GB RAM) no soporta rolling deployments sin downtime.

**Configuración actual:**

```yaml
HospitalEcsService:
  Properties:
    DesiredCount: 1
    DeploymentConfiguration:
      MinimumHealthyPercent: 100  # Mantener 1 tarea durante deployment
      MaximumPercent: 200          # Permite 2 tareas simultáneas
```

**Constraint:** Rolling deployment requiere ~1.2GB (old task 600MB + new task 600MB), pero solo hay 1GB disponible.

**Síntomas:**
- CloudFormation stuck en `UPDATE_IN_PROGRESS` por 15+ minutos
- ECS service events: `"no container instance met all of its requirements...insufficient memory available"`
- CloudFormation puede entrar en `UPDATE_ROLLBACK_IN_PROGRESS` y quedar bloqueado

**Soluciones:**

**Opción A - Aceptar downtime durante deployments:**

```yaml
DeploymentConfiguration:
  MinimumHealthyPercent: 0    # Permite detener la tarea vieja primero
  MaximumPercent: 100         # Solo 1 tarea a la vez
```

**Opción B - Upgrade a t3.small (2GB RAM):**

Costo adicional: ~$14/mes (~$0.0208/hora)

```yaml
Parameters:
  InstanceType:
    Type: String
    Default: t3.small  # Cambia de t3.micro
```

**Opción C - Manual deployment cuando hay cambios:**

```bash
# 1. Forzar detener tarea vieja
TASK=$(aws ecs list-tasks --cluster hospital-cluster --service-name hospital-service --query 'taskArns[0]' --output text)
aws ecs stop-task --cluster hospital-cluster --task $TASK --reason "Manual deployment"

# 2. Esperar 30 segundos
sleep 30

# 3. Deploy nuevo template
aws cloudformation deploy \
  --template-file infra/cloudformation.yml \
  --stack-name hospital-system \
  --capabilities CAPABILITY_NAMED_IAM
```

**Opción D - Migrar a RDS + ElastiCache:**

Libera ~400MB moviendo PostgreSQL y Redis a servicios gestionados. Costo adicional: ~$26/mes.

**Recomendación:** Para desarrollo, usar **Opción A** (aceptar downtime). Para producción, usar **Opción B** (instancia más grande).

### Problemas Comunes y Soluciones

#### 1. CloudFormation Stuck in UPDATE_ROLLBACK_IN_PROGRESS

**Síntoma:** Stack lleva 20+ minutos en rollback sin progreso.

**Causa:** ECS service tiene 2 deployments bloquead os por constraints de memoria.

**Verificar:**

```bash
aws ecs describe-services --cluster hospital-cluster --services hospital-service \
  --query 'services[0].deployments[*].{Status:status,TaskDef:taskDefinition}'
```

Si ves 2 deployments con mismo task definition → bloqueado.

**Solución:**

```bash
# Opción 1: Esperar (puede tomar 30-60 min)

# Opción 2: Forzar nueva deployment
aws ecs update-service --cluster hospital-cluster --service hospital-service --force-new-deployment

# Opción 3: Delete stack y recreate (más rápido)
aws cloudformation delete-stack --stack-name hospital-system
aws cloudformation wait stack-delete-complete --stack-name hospital-system
# Luego redeploy (15 min total)
```

#### 2. Lambda "Invalid revision number" Error

**Síntoma:** `UpdateService` falla con invalid revision.

**Causa:** Timing issue - CloudFormation intenta usar task definition que aún no existe/está en rollback.

**Solución:** Esperar a que CloudFormation complete rollback, luego:

```bash
# Obtener última task definition manualmente
NEW_TASK_DEF=$(aws ecs list-task-definitions --family-prefix hospital-hospital --sort DESC --max-items 1 --query 'taskDefinitionArns[0]' --output text)

# Actualizar servicio directamente
aws ecs update-service --cluster hospital-cluster --service hospital-service --task-definition $NEW_TASK_DEF
```

#### 3. Lambda Multi-Arch Manifest Error

**Síntoma:** `"image manifest, config or layer media type is not supported"`

**Causa:** Docker buildx genera manifest multi-arch por defecto.

**Solución:** Siempre usar flags específicos:

```bash
docker buildx build --platform linux/amd64 \
  --output type=docker \
  --provenance=false \
  --sbom=false \
  -f apps/notification-service/Dockerfile.lambda \
  -t $ECR/hospital-notification:latest .
```

**No funciona:**
```bash
# ❌ Sin --platform
docker build -f apps/notification-service/Dockerfile.lambda ...

# ❌ Con --load (genera manifest list)
docker buildx build --load ...
```

#### 4. ALB Returns 404 for /api/v1/auth/health

**Síntoma:** `curl http://$ALB_DNS/api/v1/auth/health` retorna 404.

**Causa:** Controller path no incluye prefijo `/auth/`.

**Verificación:**

```bash
# Ver logs del container auth-service
aws logs tail /ecs/hospital/auth --follow

# Debe mostrar:
# Nest Mapped {/auth/health, GET} route
```

**Solución:** Actualizar controller (ver sección "Auth Health Controller Path" arriba).

#### 5. TypeORM "relation does not exist" en Producción

**Síntoma:** 500 Internal Server Error, logs muestran `QueryFailedError: relation "users" does not exist`.

**Causa:** `synchronize` deshabilitado enproducción.

**Verificación:**

```bash
# Check env vars del container
aws ecs describe-task-definition --task-definition hospital-hospital:LATEST \
  --query 'taskDefinition.containerDefinitions[?name==`auth-service`].environment'
```

**Solución:** Agregar `DB_SYNCHRONIZE=true` en CloudFormation (ver sección arriba).

**Producción real:** Cambiar a `DB_SYNCHRONIZE=false` y usar `npm run migration:run`.

### Script de Comando de Despliegue Completo

**Archivo:** `scripts/deploy-aws.sh` (crear este script)

```bash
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
```

**Uso:**

```bash
chmod +x scripts/deploy-aws.sh
./scripts/deploy-aws.sh
```

### Checklist de Despliegue

Antes de `aws cloudformation deploy`:

- [ ] Repositorios ECR creados (hospital-auth, hospital-core, hospital-notification)
- [ ] IAM policy aplicada al usuario de despliegue
- [ ] `DB_SYNCHRONIZE: 'true'` en task definition environments
- [ ] `PGDATABASE: postgres` en db-init container
- [ ] Lambda Dockerfile incluye `--platform linux/amd64 --provenance=false --sbom=false`
- [ ] Auth health controller path es `@Controller('auth/health')`
- [ ] SQS consumer usa `process()` method, no `handle()`

Después del primer despliegue exitoso:

- [ ] Cambiar `DB_SYNCHRONIZE` a `'false'` en CloudFormation
- [ ] Crear y ejecutar migraciones TypeORM
- [ ] Configurar alarmas CloudWatch (ECS CPU/Memory, ALB 5xx rate, SQS DLQ depth)
- [ ] Configurar backups de PostgreSQL (EBS snapshots o migrar a RDS)
- [ ] Configurar SSL certificate en ALB (ACM + Route53)

---
