import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  Alert,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { COLORS } from '../../theme/colors.js';
import { FONTS } from '../../theme/typography.js';
import AppIcon from '../../components/AppIcon.js';
import { Platform } from 'react-native';

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const localApiPattern = /https?:\/\/(localhost|127\.0\.0\.1):2323/;

const resolvePaymentUrl = (url) => {
  if (configuredApiUrl) {
    return url.replace(localApiPattern, configuredApiUrl);
  }

  if (Platform.OS === 'android') {
    return url
      .replace('//localhost:2323', '//10.0.2.2:2323')
      .replace('//127.0.0.1:2323', '//10.0.2.2:2323');
  }

  return url;
};

export default function PaymentWebView({ route, navigation }) {
  const { azulPaymentUrl, amount } = route.params;
  const [loading, setLoading] = useState(true);
  const webViewRef = React.useRef(null);

  const targetUrl = resolvePaymentUrl(azulPaymentUrl);

  const checkRedirect = (url) => {
    if (!url) return false;

    if (url.startsWith('carrito://payment-success')) {
      navigation.navigate('WalletMain');
      Alert.alert(
        '¡Pago exitoso!',
        `Se han agregado RD$ ${amount.toFixed(2)} a tu saldo.`
      );
      return true;
    }

    if (url.startsWith('carrito://payment-failed')) {
      navigation.navigate('WalletMain');
      Alert.alert(
        'Pago fallido',
        'El pago no pudo ser procesado. Inténtalo de nuevo.'
      );
      return true;
    }

    return false;
  };

  // Redirect any backend payment callback through the active API tunnel.
  const handleShouldStartLoad = (request) => {
    const { url } = request;

    if (checkRedirect(url)) {
      return false; // block load
    }

    if (localApiPattern.test(url)) {
      const redirectedUrl = resolvePaymentUrl(url);

      // Use a brief timeout to let the block finish, then load the corrected URL
      setTimeout(() => {
        webViewRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(redirectedUrl)};`);
      }, 50);
      return false;
    }

    return true;
  };

  // For Android / Fallback (onNavigationStateChange is called when page changes)
  const handleNavigationStateChange = (navState) => {
    checkRedirect(navState.url);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerBar}>
        <TouchableOpacity
          style={styles.cancelButton}
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
        >
          <AppIcon name="close" size={19} color={COLORS.error} />
          <Text style={styles.cancelButtonText}>Cancelar</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pago Seguro</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.webContainer}>
        <WebView
          ref={webViewRef}
          source={{ uri: targetUrl }}
          style={styles.webview}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onShouldStartLoadWithRequest={handleShouldStartLoad}
          onNavigationStateChange={handleNavigationStateChange}
          originWhitelist={['https://*', 'http://*', 'carrito://*']}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />

        {loading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Cargando pasarela...</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
  },
  cancelButton: {
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cancelButtonText: {
    color: COLORS.error,
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.semibold,
  },
  headerTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: FONTS.weights.bold,
    color: COLORS.text,
  },
  placeholder: {
    width: 80, // rough balance for cancel button width
  },
  webContainer: {
    flex: 1,
    position: 'relative',
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(248, 250, 252, 0.9)', // slightly transparent Slate 50
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
    fontWeight: FONTS.weights.medium,
  },
});
