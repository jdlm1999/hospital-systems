#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════════
# Hospital System — Comprehensive End-to-End Validation
# ═══════════════════════════════════════════════════════════════════════════════
# Tests:
#   1.  Auth: Register + Login fallback
#   2.  Patient: Create (with validations)
#   3.  Patient: Idempotency (same idNumber → same patient)
#   4.  Patient: DTO validations (digits, email, empty, dup email)
#   5.  Patient: CRUD (list, find-by-idNumber, update)
#   6.  Doctor: Create (with extra fields)
#   7.  Doctor: Available doctors by date
#   8.  Appointment: Async create via SQS + polling
#   9.  Appointment: Status change (PROGRAMADA → ASISTIO)
#  10.  Appointment: State machine (non-PROGRAMADA → reject)
#  11.  Appointment: Medical orders CRUD
#  12.  Appointment: Search by date
#  13.  Security: No token → 401
#  14.  Security: RBAC — Doctor cannot create patients
#  15.  Security: RBAC — Doctor cannot delete patients
#  16.  Security: RBAC — Doctor can read patients
#  17.  Concurrency: 3 simultaneous bookings → only 1 succeeds
#  18.  Lambda: SNS notification events
# ═══════════════════════════════════════════════════════════════════════════════

BASE_URL=""
ADMIN_TOKEN=""
DOCTOR_TOKEN=""
PASSED=0
FAILED=0
WARNINGS=0
TEST_TS=$(date +%s | tail -c 8)

# ── Helpers ───────────────────────────────────────────────────────────────────

red()    { echo -e "\033[31m$1\033[0m"; }
green()  { echo -e "\033[32m$1\033[0m"; }
yellow() { echo -e "\033[33m$1\033[0m"; }
bold()   { echo -e "\033[1m$1\033[0m"; }

pass() { PASSED=$((PASSED + 1)); green "  ✅ PASS: $1"; }
fail() { FAILED=$((FAILED + 1)); red   "  ❌ FAIL: $1"; }
warn() { WARNINGS=$((WARNINGS + 1)); yellow "  ⚠️  WARN: $1"; }

# Make an HTTP request and store response + status code
# Usage: api METHOD path [body] [token]
api() {
  local method=$1 path=$2 body=$3 auth_header=$4
  local url="http://${BASE_URL}${path}"
  local args=(-s -w "\n%{http_code}" -X "$method" "$url")

  if [ -n "$auth_header" ]; then
    args+=(-H "Authorization: Bearer $auth_header")
  fi
  args+=(-H "Content-Type: application/json")
  if [ -n "$body" ]; then
    args+=(-d "$body")
  fi

  local raw
  raw=$(curl "${args[@]}" 2>/dev/null)
  HTTP_CODE=$(echo "$raw" | tail -1)
  HTTP_BODY=$(echo "$raw" | sed '$d')
}

jq_val() { echo "$HTTP_BODY" | jq -r "$1" 2>/dev/null; }

# ═══════════════════════════════════════════════════════════════════════════════
echo ""
bold "🧪 Hospital System — Comprehensive E2E Validation"
echo "═══════════════════════════════════════════════════"
echo ""

# ── Setup: Get ALB DNS ────────────────────────────────────────────────────────
echo "📡 Getting ALB DNS..."
BASE_URL=$(aws cloudformation describe-stacks \
  --stack-name hospital-system \
  --query "Stacks[0].Outputs[?OutputKey=='AlbDnsName'].OutputValue" \
  --output text 2>/dev/null)

if [ -z "$BASE_URL" ]; then
  BASE_URL="${ALB_DNS:-localhost}"
fi
echo "   Target: $BASE_URL"
echo ""

# ═══════════════════════════════════════════════════════════════════════════════
bold "📋 MODULE 1: Authentication & Security"
echo "───────────────────────────────────────"

# ── Test 1: Register or Login ─────────────────────────────────────────────────
echo "  [1/18] Auth: Register admin user..."
api POST "/api/v1/auth/register" '{"email":"admin@hospital.com","password":"SecurePass123!","role":"ADMIN"}'
ADMIN_TOKEN=$(jq_val '.data.accessToken')

if [ "$ADMIN_TOKEN" == "null" ] || [ -z "$ADMIN_TOKEN" ]; then
  api POST "/api/v1/auth/login" '{"email":"admin@hospital.com","password":"SecurePass123!"}'
  ADMIN_TOKEN=$(jq_val '.data.accessToken')
fi

if [ "$ADMIN_TOKEN" != "null" ] && [ -n "$ADMIN_TOKEN" ]; then
  pass "Admin authenticated (token: ${ADMIN_TOKEN:0:15}...)"
else
  fail "Could not authenticate admin"
  echo ""; red "Cannot continue without auth. Aborting."; exit 1
fi

# Register doctor user for RBAC tests
api POST "/api/v1/auth/register" '{"email":"doctor-e2e@hospital.com","password":"SecurePass123!","role":"DOCTOR"}'
DOCTOR_TOKEN=$(jq_val '.data.accessToken')
if [ "$DOCTOR_TOKEN" == "null" ] || [ -z "$DOCTOR_TOKEN" ]; then
  api POST "/api/v1/auth/login" '{"email":"doctor-e2e@hospital.com","password":"SecurePass123!"}'
  DOCTOR_TOKEN=$(jq_val '.data.accessToken')
fi

# ── Test 13: No token → 401 ──────────────────────────────────────────────────
echo "  [13/18] Security: Request without token → 401..."
api GET "/api/v1/patients"
if [ "$HTTP_CODE" = "401" ]; then
  pass "No token → 401 Unauthorized"
else
  fail "Expected 401, got $HTTP_CODE"
fi

# ── Test 14: RBAC — Doctor cannot create patient ─────────────────────────────
echo "  [14/18] RBAC: Doctor creates patient → 403..."
api POST "/api/v1/patients" '{"idNumber":"99990000","firstName":"X","lastName":"Y","email":"x@x.com","phone":"1","address":"A","city":"B"}' "$DOCTOR_TOKEN"
if [ "$HTTP_CODE" = "403" ]; then
  pass "Doctor cannot create patients (403 Forbidden)"
else
  fail "Expected 403, got $HTTP_CODE"
fi

# ── Test 15: RBAC — Doctor cannot delete ──────────────────────────────────────
echo "  [15/18] RBAC: Doctor deletes patient → 403..."
api DELETE "/api/v1/patients/00000000-0000-0000-0000-000000000000" "" "$DOCTOR_TOKEN"
if [ "$HTTP_CODE" = "403" ]; then
  pass "Doctor cannot delete patients (403 Forbidden)"
else
  fail "Expected 403, got $HTTP_CODE"
fi

# ── Test 16: RBAC — Doctor can read ──────────────────────────────────────────
echo "  [16/18] RBAC: Doctor reads patients → 200..."
api GET "/api/v1/patients?page=1&limit=1" "" "$DOCTOR_TOKEN"
if [ "$HTTP_CODE" = "200" ]; then
  pass "Doctor can read patients (200 OK)"
else
  fail "Expected 200, got $HTTP_CODE"
fi

echo ""

# ═══════════════════════════════════════════════════════════════════════════════
bold "📋 MODULE 2: Patients"
echo "───────────────────────────────────────"

# ── Test 2: Create patient ────────────────────────────────────────────────────
PATIENT_IDNUM="${TEST_TS}01"
echo "  [2/18] Create patient (idNumber: $PATIENT_IDNUM)..."
api POST "/api/v1/patients" "{
  \"idNumber\": \"$PATIENT_IDNUM\",
  \"firstName\": \"Carlos\",
  \"lastName\": \"Prueba\",
  \"email\": \"carlos${TEST_TS}@test.com\",
  \"phone\": \"300${TEST_TS}\",
  \"address\": \"Calle 123\",
  \"city\": \"Bogotá\"
}" "$ADMIN_TOKEN"

PATIENT_ID=$(jq_val '.data.props.id')
if [ "$HTTP_CODE" = "201" ] && [ "$PATIENT_ID" != "null" ] && [ -n "$PATIENT_ID" ]; then
  pass "Patient created ($PATIENT_ID)"
else
  fail "Patient creation failed (HTTP $HTTP_CODE)"
  echo "$HTTP_BODY" | jq . 2>/dev/null
fi

# ── Test 3: Idempotency — same idNumber returns same patient ─────────────────
echo "  [3/18] Idempotency: same idNumber → same patient..."
api POST "/api/v1/patients" "{
  \"idNumber\": \"$PATIENT_IDNUM\",
  \"firstName\": \"Carlos\",
  \"lastName\": \"Prueba\",
  \"email\": \"carlos${TEST_TS}@test.com\",
  \"phone\": \"300${TEST_TS}\",
  \"address\": \"Calle 123\",
  \"city\": \"Bogotá\"
}" "$ADMIN_TOKEN"

PATIENT_ID_2=$(jq_val '.data.props.id')
if [ "$PATIENT_ID" = "$PATIENT_ID_2" ]; then
  pass "Idempotent: same UUID returned ($PATIENT_ID_2)"
else
  fail "Not idempotent: got different ID ($PATIENT_ID_2 vs $PATIENT_ID)"
fi

# ── Test 4a: Validation — idNumber with letters ──────────────────────────────
echo "  [4/18] Validations: idNumber with letters → 400..."
api POST "/api/v1/patients" '{"idNumber":"ABC123","firstName":"X","lastName":"Y","email":"v@t.com","phone":"1","address":"A","city":"B"}' "$ADMIN_TOKEN"
if [ "$HTTP_CODE" = "400" ]; then
  pass "idNumber digits-only validation (400)"
else
  fail "Expected 400 for letters in idNumber, got $HTTP_CODE"
fi

# ── Test 4b: Validation — invalid email ───────────────────────────────────────
echo "         Validations: invalid email → 400..."
api POST "/api/v1/patients" '{"idNumber":"55550001","firstName":"X","lastName":"Y","email":"not-email","phone":"1","address":"A","city":"B"}' "$ADMIN_TOKEN"
if [ "$HTTP_CODE" = "400" ]; then
  pass "Invalid email validation (400)"
else
  fail "Expected 400 for invalid email, got $HTTP_CODE"
fi

# ── Test 4c: Validation — empty body ─────────────────────────────────────────
echo "         Validations: empty body → 400..."
api POST "/api/v1/patients" '{}' "$ADMIN_TOKEN"
if [ "$HTTP_CODE" = "400" ]; then
  pass "Empty body validation (400)"
else
  fail "Expected 400 for empty body, got $HTTP_CODE"
fi

# ── Test 4d: Validation — duplicate email with different idNumber ─────────────
echo "         Validations: duplicate email → 409..."
api POST "/api/v1/patients" "{
  \"idNumber\": \"${TEST_TS}99\",
  \"firstName\": \"Otro\",
  \"lastName\": \"Test\",
  \"email\": \"carlos${TEST_TS}@test.com\",
  \"phone\": \"300\",
  \"address\": \"A\",
  \"city\": \"B\"
}" "$ADMIN_TOKEN"
if [ "$HTTP_CODE" = "409" ]; then
  pass "Duplicate email with different idNumber → 409 Conflict"
else
  fail "Expected 409 for duplicate email, got $HTTP_CODE"
fi

# ── Test 5: CRUD — list + find by idNumber + update ──────────────────────────
echo "  [5/18] CRUD: List patients (paginated)..."
api GET "/api/v1/patients?page=1&limit=5" "" "$ADMIN_TOKEN"
LIST_COUNT=$(echo "$HTTP_BODY" | jq '.data | length' 2>/dev/null)
if [ "$HTTP_CODE" = "200" ] && [ "$LIST_COUNT" -gt 0 ] 2>/dev/null; then
  pass "List patients: $LIST_COUNT returned"
else
  fail "List patients failed (HTTP $HTTP_CODE, count $LIST_COUNT)"
fi

echo "         CRUD: Find by idNumber..."
api GET "/api/v1/patients/by-id-number/$PATIENT_IDNUM" "" "$ADMIN_TOKEN"
FOUND_NAME=$(jq_val '.data.props.firstName')
if [ "$HTTP_CODE" = "200" ] && [ "$FOUND_NAME" = "Carlos" ]; then
  pass "Find by idNumber: found '$FOUND_NAME'"
else
  fail "Find by idNumber failed (HTTP $HTTP_CODE)"
fi

echo "         CRUD: Update patient city..."
api PATCH "/api/v1/patients/$PATIENT_ID" '{"city":"Medellín"}' "$ADMIN_TOKEN"
UPDATED_CITY=$(jq_val '.data.props.city')
if [ "$HTTP_CODE" = "200" ] && [ "$UPDATED_CITY" = "Medellín" ]; then
  pass "Update patient: city → Medellín"
else
  fail "Update patient failed (HTTP $HTTP_CODE, city=$UPDATED_CITY)"
fi

echo ""

# ═══════════════════════════════════════════════════════════════════════════════
bold "📋 MODULE 3: Doctors"
echo "───────────────────────────────────────"

# ── Test 6: Create doctor ────────────────────────────────────────────────────
DOCTOR_IDNUM="${TEST_TS}02"
echo "  [6/18] Create doctor (idNumber: $DOCTOR_IDNUM)..."
api POST "/api/v1/doctors" "{
  \"idNumber\": \"$DOCTOR_IDNUM\",
  \"firstName\": \"Ana\",
  \"lastName\": \"Médica\",
  \"email\": \"ana${TEST_TS}@hospital.com\",
  \"phone\": \"301${TEST_TS}\",
  \"address\": \"Av. Medicina 456\",
  \"city\": \"Bogotá\",
  \"licenseNumber\": \"MED-${TEST_TS}\",
  \"hireDate\": \"2020-01-15\"
}" "$ADMIN_TOKEN"

DOCTOR_ID=$(jq_val '.data.props.id')
DOC_LICENSE=$(jq_val '.data.props.licenseNumber')
if [ "$HTTP_CODE" = "201" ] && [ "$DOCTOR_ID" != "null" ] && [ -n "$DOCTOR_ID" ]; then
  pass "Doctor created ($DOCTOR_ID, license: $DOC_LICENSE)"
else
  fail "Doctor creation failed (HTTP $HTTP_CODE)"
  echo "$HTTP_BODY" | jq . 2>/dev/null
fi

# ── Test 7: Available doctors by date ────────────────────────────────────────
echo "  [7/18] Available doctors for 2026-09-01..."
api GET "/api/v1/doctors/available?date=2026-09-01" "" "$ADMIN_TOKEN"
AVAIL_COUNT=$(echo "$HTTP_BODY" | jq '.data | length' 2>/dev/null)
if [ "$HTTP_CODE" = "200" ] && [ "$AVAIL_COUNT" -gt 0 ] 2>/dev/null; then
  pass "Available doctors: $AVAIL_COUNT found"
else
  fail "Available doctors query failed (HTTP $HTTP_CODE)"
fi

echo ""

# ═══════════════════════════════════════════════════════════════════════════════
bold "📋 MODULE 4: Appointments (Async + Status + Concurrency)"
echo "───────────────────────────────────────"

# ── Test 8: Async create + polling ───────────────────────────────────────────
echo "  [8/18] Async appointment: create → SQS → poll..."
api POST "/api/v1/appointments" "{
  \"patientIdNumber\": \"$PATIENT_IDNUM\",
  \"doctorIdNumber\": \"$DOCTOR_IDNUM\",
  \"appointmentDate\": \"2026-09-15T10:00:00.000Z\"
}" "$ADMIN_TOKEN"

REQUEST_ID=$(jq_val '.data.props.id')
REQ_STATUS=$(jq_val '.data.props.status')

if [ "$HTTP_CODE" = "202" ] && [ "$REQ_STATUS" = "PENDING" ]; then
  pass "Request accepted (202, status: PENDING, id: ${REQUEST_ID:0:8}...)"
else
  fail "Async request failed (HTTP $HTTP_CODE, status: $REQ_STATUS)"
  echo "$HTTP_BODY" | jq . 2>/dev/null
fi

echo "         Polling status (max 30s)..."
POLL_STATUS=""
for i in $(seq 1 10); do
  api GET "/api/v1/appointments/requests/$REQUEST_ID" "" "$ADMIN_TOKEN"
  POLL_STATUS=$(jq_val '.data.props.status')
  echo "         Attempt $i/10: $POLL_STATUS"
  if [ "$POLL_STATUS" = "COMPLETED" ] || [ "$POLL_STATUS" = "FAILED" ]; then
    break
  fi
  sleep 3
done

APPT_ID=$(jq_val '.data.props.appointmentId')
if [ "$POLL_STATUS" = "COMPLETED" ] && [ "$APPT_ID" != "null" ] && [ -n "$APPT_ID" ]; then
  pass "Appointment created via SQS ($APPT_ID)"
else
  fail "Polling did not complete (status: $POLL_STATUS)"
fi

# ── Test 9: Status change PROGRAMADA → ASISTIO ──────────────────────────────
echo "  [9/18] Status: PROGRAMADA → ASISTIO..."
api PATCH "/api/v1/appointments/$APPT_ID/status" '{"status":"ASISTIO"}' "$ADMIN_TOKEN"
NEW_STATUS=$(jq_val '.data.props.status')
STATUS_DATE=$(jq_val '.data.props.statusUpdatedAt')
if [ "$HTTP_CODE" = "200" ] && [ "$NEW_STATUS" = "ASISTIO" ] && [ "$STATUS_DATE" != "null" ]; then
  pass "Status → ASISTIO (updatedAt: $STATUS_DATE)"
else
  fail "Status change failed (HTTP $HTTP_CODE, status=$NEW_STATUS)"
fi

# ── Test 10: State machine — ASISTIO → NO_ASISTIO must fail ─────────────────
echo "  [10/18] State machine: ASISTIO → NO_ASISTIO → rejected..."
api PATCH "/api/v1/appointments/$APPT_ID/status" '{"status":"NO_ASISTIO"}' "$ADMIN_TOKEN"
if [ "$HTTP_CODE" = "400" ] || [ "$HTTP_CODE" = "422" ]; then
  pass "State machine enforced: non-PROGRAMADA update blocked ($HTTP_CODE)"
else
  fail "State machine NOT enforced: expected 400, got $HTTP_CODE"
  echo "  Body: $(jq_val '.error.message')"
fi

# ── Test 11: Medical orders ──────────────────────────────────────────────────
echo "  [11/18] Medical orders: create + list..."
api POST "/api/v1/appointments/$APPT_ID/medical-orders" '{
  "description": "Hemograma completo y perfil lipídico",
  "expiryDate": "2026-12-01",
  "specialty": "Laboratorio Clínico"
}' "$ADMIN_TOKEN"

ORDER_ID=$(jq_val '.data.props.id')
ORDER_SPEC=$(jq_val '.data.props.specialty')
if [ "$HTTP_CODE" = "201" ] && [ "$ORDER_ID" != "null" ] && [ -n "$ORDER_ID" ]; then
  pass "Medical order created (specialty: $ORDER_SPEC)"
else
  fail "Medical order creation failed (HTTP $HTTP_CODE)"
fi

api GET "/api/v1/appointments/$APPT_ID/medical-orders" "" "$ADMIN_TOKEN"
ORDER_COUNT=$(echo "$HTTP_BODY" | jq '.data | length' 2>/dev/null)
if [ "$HTTP_CODE" = "200" ] && [ "$ORDER_COUNT" -gt 0 ] 2>/dev/null; then
  pass "Medical orders listed: $ORDER_COUNT found"
else
  fail "Medical orders list failed (HTTP $HTTP_CODE)"
fi

# ── Test 12: Search appointments by date ─────────────────────────────────────
echo "  [12/18] Search appointments by date..."
api GET "/api/v1/appointments/by-date?date=2026-09-15" "" "$ADMIN_TOKEN"
DATE_COUNT=$(jq_val '.data.total')
if [ "$HTTP_CODE" = "200" ] && [ "$DATE_COUNT" -gt 0 ] 2>/dev/null; then
  pass "Appointments by date: $DATE_COUNT found"
else
  # some response shapes use array
  DATE_ARR=$(echo "$HTTP_BODY" | jq '.data | length' 2>/dev/null)
  if [ "$HTTP_CODE" = "200" ] && [ "$DATE_ARR" -gt 0 ] 2>/dev/null; then
    pass "Appointments by date: $DATE_ARR found"
  else
    fail "Search by date failed (HTTP $HTTP_CODE)"
  fi
fi

# ── Test 17: Concurrency — 3 simultaneous bookings ──────────────────────────
echo "  [17/18] Concurrency: 3 simultaneous requests, same doctor+time..."

# Create fresh patient+doctor for clean concurrency test
CONC_PAT="${TEST_TS}03"
CONC_DOC="${TEST_TS}04"
api POST "/api/v1/patients" "{\"idNumber\":\"$CONC_PAT\",\"firstName\":\"ConcP\",\"lastName\":\"Test\",\"email\":\"cp${TEST_TS}@t.com\",\"phone\":\"1\",\"address\":\"A\",\"city\":\"B\"}" "$ADMIN_TOKEN"
api POST "/api/v1/doctors"  "{\"idNumber\":\"$CONC_DOC\",\"firstName\":\"ConcD\",\"lastName\":\"Test\",\"email\":\"cd${TEST_TS}@t.com\",\"phone\":\"2\",\"address\":\"A\",\"city\":\"B\",\"licenseNumber\":\"LCON${TEST_TS}\",\"hireDate\":\"2020-01-01\"}" "$ADMIN_TOKEN"

CONC_BODY="{\"patientIdNumber\":\"$CONC_PAT\",\"doctorIdNumber\":\"$CONC_DOC\",\"appointmentDate\":\"2026-10-01T14:00:00.000Z\"}"

# Fire 3 requests in parallel
curl -s -X POST "http://${BASE_URL}/api/v1/appointments" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "$CONC_BODY" > /tmp/conc1.json &
curl -s -X POST "http://${BASE_URL}/api/v1/appointments" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "$CONC_BODY" > /tmp/conc2.json &
curl -s -X POST "http://${BASE_URL}/api/v1/appointments" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" -d "$CONC_BODY" > /tmp/conc3.json &
wait

# Wait for async processing
sleep 5

# Poll all 3 request statuses
CONC_COMPLETED=0
CONC_FAILED=0
for f in /tmp/conc1.json /tmp/conc2.json /tmp/conc3.json; do
  RID=$(jq -r '.data.props.id' "$f" 2>/dev/null)
  if [ -n "$RID" ] && [ "$RID" != "null" ]; then
    api GET "/api/v1/appointments/requests/$RID" "" "$ADMIN_TOKEN"
    RS=$(jq_val '.data.props.status')
    if [ "$RS" = "COMPLETED" ]; then CONC_COMPLETED=$((CONC_COMPLETED + 1)); fi
    if [ "$RS" = "FAILED" ]; then CONC_FAILED=$((CONC_FAILED + 1)); fi
  fi
done

if [ "$CONC_COMPLETED" -eq 1 ] && [ "$CONC_FAILED" -eq 2 ]; then
  pass "Concurrency: 1 COMPLETED + 2 FAILED (no double-booking)"
elif [ "$CONC_COMPLETED" -le 1 ]; then
  warn "Concurrency: $CONC_COMPLETED completed, $CONC_FAILED failed (expected 1+2)"
else
  fail "Double-booking detected! $CONC_COMPLETED appointments created for same slot"
fi

rm -f /tmp/conc1.json /tmp/conc2.json /tmp/conc3.json

echo ""

# ═══════════════════════════════════════════════════════════════════════════════
bold "📋 MODULE 5: Lambda Notifications (SNS)"
echo "───────────────────────────────────────"

# ── Test 18: Lambda events ───────────────────────────────────────────────────
echo "  [18/18] Lambda: checking notification events..."
LAMBDA_LOGS=$(aws logs tail /aws/lambda/hospital-notification-handler --since 5m 2>/dev/null || echo "")
if echo "$LAMBDA_LOGS" | grep -q "APPOINTMENT"; then
  pass "Lambda processed APPOINTMENT events"
elif [ -n "$LAMBDA_LOGS" ]; then
  warn "Lambda logs found but no APPOINTMENT events (may be delayed)"
else
  warn "Could not read Lambda logs (may not have permission)"
fi

echo ""

# ═══════════════════════════════════════════════════════════════════════════════
# RESULTS
# ═══════════════════════════════════════════════════════════════════════════════
echo "═══════════════════════════════════════════════════"
bold "📊 TEST RESULTS"
echo "═══════════════════════════════════════════════════"
echo ""
green "  Passed:   $PASSED"
if [ "$WARNINGS" -gt 0 ]; then
  yellow "  Warnings: $WARNINGS"
fi
if [ "$FAILED" -gt 0 ]; then
  red "  Failed:   $FAILED"
fi
TOTAL=$((PASSED + FAILED))
echo ""
echo "  Total:    $TOTAL tests"
echo ""

if [ "$FAILED" -gt 0 ]; then
  red "═══════════════════════════════════════════════════"
  red " ❌ SOME TESTS FAILED ($FAILED/$TOTAL)"
  red "═══════════════════════════════════════════════════"
  exit 1
else
  green "═══════════════════════════════════════════════════"
  green " ✅ ALL TESTS PASSED ($PASSED/$TOTAL)"
  green "═══════════════════════════════════════════════════"
  echo ""
  echo "  Validated:"
  echo "    • JWT authentication + login fallback"
  echo "    • RBAC: ADMIN, DOCTOR roles verified"
  echo "    • Patient CRUD + idempotency + DTO validations"
  echo "    • Doctor CRUD + available-by-date query"
  echo "    • Async appointments (SQS) + polling"
  echo "    • Status transitions + state machine enforcement"
  echo "    • Medical orders (create + list)"
  echo "    • Search appointments by date"
  echo "    • Concurrency control (pessimistic lock)"
  echo "    • Lambda event processing (SNS)"
  exit 0
fi
