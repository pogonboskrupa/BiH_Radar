import { Pressable, StyleSheet, Text } from 'react-native';

type ButtonProps = { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean };

// Large targets: the app is used in a car.
export const Button = ({ label, onPress, disabled = false, secondary = false }: ButtonProps) => (
  <Pressable
    accessibilityRole="button"
    disabled={disabled}
    onPress={onPress}
    style={[styles.button, secondary && styles.secondary, disabled && styles.disabled]}
  >
    <Text style={[styles.label, secondary && styles.secondaryLabel]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  button: { backgroundColor: '#1d4ed8', borderRadius: 16, minHeight: 60, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: '#e5e7eb' },
  disabled: { opacity: 0.5 },
  label: { color: '#fff', fontSize: 18, fontWeight: '700' },
  secondaryLabel: { color: '#111827' },
});
