
### Step 1: Generate a fresh QR token
QR=$(curl -s "http://localhost:2323/api/wallet/generate-qr?passengerId=psg_123456789" | grep -o '"qrToken":"[^"]*"' | cut -d'"' -f4)
echo "Token: $QR"

### Step 2: Register a driver (if not already)
curl -s -X POST http://localhost:2323/api/auth/register-driver \
  -H "Content-Type: application/json" \
  -d '{"uid":"drv_987654321","fullName":"Juan Pérez","vehiclePlate":"A123456","vehicleType":"guagua","assignedRoute":"La Romana"}'

### Step 3: Charge the fare
curl -s -X POST http://localhost:2323/api/trips/charge \
  -H "Content-Type: application/json" \
  -d "{\"choferId\":\"drv_987654321\",\"qrToken\":\"$QR\",\"fareAmount\":100.00}"

# Expected response (status 200):
# ```json
# {
#   "success": true,
#   "message": "Fare charged successfully.",
#   "tripId": "mock_id_xxxxxxxxx",
#   "remainingPassengerBalance": 900
# }
# ```

### Step 4: Test with expired/invalid token
curl -s -X POST http://localhost:2323/api/trips/charge \
  -H "Content-Type: application/json" \
  -d '{"choferId":"drv_987654321","qrToken":"invalid.token.here","fareAmount":100.00}'

# Expected (status 401):
# ```json
# {
#   "success": false,
#   "error": "QR inválido"
# }
# ```

### Step 5: Test validation (missing choferId)
curl -s -X POST http://localhost:2323/api/trips/charge \
  -H "Content-Type: application/json" \
  -d '{"qrToken":"some.token","fareAmount":100.00}'

# Expected (status 400):
# ```json
# {
#   "success": false,
#   "error": "choferId is required"
# }
# ```
