curl -s -X POST http://localhost:2323/api/auth/register-driver \
  -H "Content-Type: application/json" \
  -d '{"uid":"drv_987654321","fullName":"Juan Pérez","vehiclePlate":"A123456","vehicleType":"guagua","assignedRoute":"La Romana"}'
echo "\n"
echo "\n"
echo "With missing fields\n"
echo "\n"
echo "\n"
# With missing fields
curl -s -X POST http://localhost:2323/api/auth/register-driver \
  -H "Content-Type: application/json" \
  -d '{"uid":"drv_987654321","vehiclePlate":"A123456","vehicleType":"guagua","assignedRoute":"La Romana - San Pedro"}'
