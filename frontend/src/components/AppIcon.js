import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors.js';

/**
 * Shared icon primitive for RUTA. Keeping the app on one icon family gives
 * navigation, actions and status states the same visual language as Figma.
 */
export default function AppIcon({
  name,
  size = 24,
  color = COLORS.primary,
  style,
  ...props
}) {
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={color}
      style={style}
      {...props}
    />
  );
}
