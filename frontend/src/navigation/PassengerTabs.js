import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from '../screens/passenger/HomeScreen.js';
import WalletScreen from '../screens/passenger/WalletScreen.js';
import TopUpScreen from '../screens/passenger/TopUpScreen.js';
import PaymentWebView from '../screens/passenger/PaymentWebView.js';
import QRScreen from '../screens/passenger/QRScreen.js';
import ProfileScreen from '../screens/passenger/ProfileScreen.js';
import AppIcon from '../components/AppIcon.js';
import { COLORS } from '../theme/colors.js';

const Tab = createBottomTabNavigator();
const WStack = createNativeStackNavigator();

function WalletStack() {
  return (
    <WStack.Navigator screenOptions={{ headerShown: false }}>
      <WStack.Screen name="WalletMain" component={WalletScreen} />
      <WStack.Screen name="TopUp" component={TopUpScreen} />
      <WStack.Screen name="PaymentWebView" component={PaymentWebView} />
    </WStack.Navigator>
  );
}

export default function PassengerTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.tabInactive,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopWidth: 0,
          height: 78,
          paddingBottom: 10,
          paddingTop: 12,
          elevation: 12,
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.08,
          shadowRadius: 8,
        },
        tabBarIcon: ({ color, focused }) => {
          const icons = {
            Home: focused ? 'home' : 'home-outline',
            Wallet: focused ? 'wallet' : 'wallet-outline',
            QR: 'qrcode',
            Profile: focused ? 'account' : 'account-outline',
          };

          return <AppIcon name={icons[route.name]} size={27} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarLabel: 'Inicio' }}
      />
      <Tab.Screen
        name="Wallet"
        component={WalletStack}
        options={{ tabBarLabel: 'Billetera' }}
      />
      <Tab.Screen
        name="QR"
        component={QRScreen}
        options={{ tabBarLabel: 'QR' }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: 'Perfil' }}
      />
    </Tab.Navigator>
  );
}
