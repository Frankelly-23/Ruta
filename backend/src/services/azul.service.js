import crypto from 'crypto';

export const isPaymentSimulationEnabled = () => {
  if (process.env.PAYMENT_SIMULATION_ENABLED === 'true') return true;
  // Keep the existing local MVP working without accidentally enabling the
  // simulator in a production environment.
  return !process.env.PAYMENT_SIMULATION_ENABLED && process.env.NODE_ENV !== 'production';
};

const getSimulationConfig = () => {
  const backendUrl = process.env.BACKEND_URL;
  // QR_SECRET is a safe compatibility fallback for the current MVP setup.
  // Production should set a distinct PAYMENT_SIMULATION_SECRET.
  const secret = process.env.PAYMENT_SIMULATION_SECRET || process.env.QR_SECRET;
  if (!backendUrl || !secret || secret.length < 32) {
    throw new Error('Payment simulation requires BACKEND_URL and a 32+ character secret');
  }
  return { backendUrl, secret };
};

const getAzulConfig = () => {
  const merchantId = process.env.AZUL_MERCHANT_ID;
  const merchantName = process.env.AZUL_MERCHANT_NAME;
  const merchantType = process.env.AZUL_MERCHANT_TYPE;
  const auth1 = process.env.AZUL_AUTH1;
  const auth2 = process.env.AZUL_AUTH2;
  const backendUrl = process.env.BACKEND_URL;
  const environment = process.env.AZUL_ENVIRONMENT || 'test';

  if (!merchantId || !merchantName || !merchantType || !auth1 || !auth2 || !backendUrl) {
    throw new Error('Azul configuration variables are missing in .env');
  }
  if (!['test', 'production'].includes(environment)) {
    throw new Error('AZUL_ENVIRONMENT must be "test" or "production"');
  }
  if (merchantId === 'tu_merchant_id' || auth1 === 'tu_auth1_key' || auth2 === 'tu_auth2_key') {
    throw new Error('Placeholder Azul credentials are not allowed');
  }
  if (process.env.NODE_ENV === 'production' && !backendUrl.startsWith('https://')) {
    throw new Error('BACKEND_URL must use HTTPS in production');
  }

  return { merchantId, merchantName, merchantType, auth1, auth2, backendUrl, environment };
};

/**
 * Builds the Azul payment page URL with all required query parameters and authentication hash.
 * 
 * @param {object} params
 * @param {string} params.passengerId
 * @param {number} params.amount
 * @param {string} params.orderNumber
 * @returns {string} The complete redirect URL for the Azul WebView
 */
export const buildAzulPaymentUrl = ({ passengerId, amount, orderNumber, simulationToken }) => {
  if (isPaymentSimulationEnabled()) {
    const { backendUrl } = getSimulationConfig();
    if (!simulationToken) throw new Error('Payment simulation token is missing');
    return `${backendUrl}/api/wallet/mock-azul-page?${new URLSearchParams({
      order: orderNumber,
      token: simulationToken
    }).toString()}`;
  }

  const config = getAzulConfig();

  const baseUrl = config.environment === 'production'
    ? 'https://pagos.azul.com.do/PaymentPage/'
    : 'https://pruebas.azul.com.do/PaymentPage/';

  // Convert amount (e.g. 500.00 to "50000")
  const amountFormatted = Math.round(amount * 100).toString();
  const itbis = '000'; // ITBIS 0% on top-ups
  const currencyCode = '$'; // Represents DOP in Azul

  const approvedUrl = `${config.backendUrl}/api/wallet/payment-confirmed`;
  const declinedUrl = `${config.backendUrl}/api/wallet/payment-declined`;
  const cancelUrl = `${config.backendUrl}/api/wallet/payment-declined`;

  // String concatenation for HMAC generation:
  // MerchantId + MerchantName + MerchantType + CurrencyCode + OrderNumber + Amount + ITBIS + ApprovedUrl + DeclinedUrl + CancelUrl
  const rawString = `${config.merchantId}${config.merchantName}${config.merchantType}${currencyCode}${orderNumber}${amountFormatted}${itbis}${approvedUrl}${declinedUrl}${cancelUrl}`;

  const authHash = crypto
    .createHmac('sha512', config.auth2)
    .update(rawString)
    .digest('hex');

  const params = new URLSearchParams({
    MerchantId: config.merchantId,
    MerchantName: config.merchantName,
    MerchantType: config.merchantType,
    CurrencyCode: currencyCode,
    OrderNumber: orderNumber,
    Amount: amountFormatted,
    ITBIS: itbis,
    ApprovedUrl: approvedUrl,
    DeclinedUrl: declinedUrl,
    CancelUrl: cancelUrl,
    AuthHash: authHash,
    CustomOrderId: passengerId // Used to track which passenger gets credited
  });

  return `${baseUrl}?${params.toString()}`;
};

/**
 * Verifies the Azul transaction response hash.
 * 
 * @param {object} params - Request query parameters returned from Azul redirection
 * @returns {object} Verification outcome details
 */
export const verifyAzulResponse = (params) => {
  const {
    OrderNumber = '',
    Amount = '',
    AuthorizationCode = '',
    DateTime = '',
    ResponseCode = '',
    IsoCode = '',
    RRN = '',
    CustomOrderId = '',
    AuthHash = ''
  } = params;

  const secret = params.PaymentSimulation === '1' && isPaymentSimulationEnabled()
    ? getSimulationConfig().secret
    : getAzulConfig().auth2;

  // Concatenate returned fields to rebuild hash:
  // OrderNumber + Amount + AuthorizationCode + DateTime + ResponseCode + IsoCode + RRN + CustomOrderId
  const rawString = `${OrderNumber}${Amount}${AuthorizationCode}${DateTime}${ResponseCode}${IsoCode}${RRN}${CustomOrderId}`;

  const expectedHash = crypto
    .createHmac('sha512', secret)
    .update(rawString)
    .digest('hex');

  const providedHash = Buffer.from(AuthHash, 'utf8');
  const calculatedHash = Buffer.from(expectedHash, 'utf8');
  const isValid = providedHash.length === calculatedHash.length &&
    crypto.timingSafeEqual(providedHash, calculatedHash);

  const amountFloat = parseFloat(Amount) / 100;

  return {
    valid: isValid,
    orderNumber: OrderNumber,
    amount: amountFloat,
    authorizationCode: AuthorizationCode,
    passengerId: CustomOrderId
  };
};

export const signMockAzulResponse = (params) => {
  const { secret } = getSimulationConfig();
  const rawString = `${params.orderNumber}${params.amount}${params.authorizationCode}${params.dateTime}${params.responseCode}${params.isoCode}${params.rrn}${params.passengerId}`;
  return crypto.createHmac('sha512', secret).update(rawString).digest('hex');
};
