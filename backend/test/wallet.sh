curl -s -X POST http://localhost:2323/api/wallet/create-payment \
  -H "Content-Type: application/json" \
  -d '{"passengerId":"psg_123456789","amount":500.00}'

 # Expected response: 
 # {
 #   "success":true,
 #   "azulPaymentUrl":"https://pruebas.azul.com.do/PaymentPage/?
 #   MerchantId=tu_merchant_id &
 #   MerchantName=Carrito+App &
 #    MerchantType=E-Commerce &
 #    CurrencyCode=%24 & 
 #    OrderNumber=ORD_1783793138170_232323 & 
 #    Amount=232300 & 
 #    ITBIS=000 & 
 #    ApprovedUrl=/payment-confirmed &
 #    DeclinedUrl=/payment-declined &
 #    CancelUrl=/payment-declined & 
 #    AuthHash=hash & 
 #    CustomOrderId=232323",
 #    "orderNumber":"ORD_1783793138170_232323",
 #    "message":"Redirect the user to azulPaymentUrl in a WebView to complete payment."
 #    }                       

curl -i -X GET "http://localhost:2323/api/wallet/payment-confirmed?OrderNumber=ORD_1783790919383_psg_123456789&Amount=50000&AuthorizationCode=123456&DateTime=20260711122000&ResponseCode=ISO8583&IsoCode=00&RRN=123456789012&CustomOrderId=psg_123456789&AuthHash=mock_hash"

curl -s -X GET "http://localhost:2323/api/wallet/balance?passengerId=psg_123456789"
