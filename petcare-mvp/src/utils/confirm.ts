import { Alert, Platform } from 'react-native';

/**
 * Asks a yes/no question. React Native Web has no Alert dialogs (Alert.alert does nothing there),
 * so the web build uses the browser's confirm box instead.
 */
export function confirmAction(opts: { title: string; message: string; confirmLabel: string; cancelLabel: string; destructive?: boolean; onConfirm: () => void }): void {
  if (Platform.OS === 'web') {
    const ask = (globalThis as { confirm?: (m: string) => boolean }).confirm;
    if (!ask || ask(`${opts.title}\n\n${opts.message}`)) opts.onConfirm();
    return;
  }
  Alert.alert(opts.title, opts.message, [
    { text: opts.cancelLabel, style: 'cancel' },
    { text: opts.confirmLabel, style: opts.destructive ? 'destructive' : 'default', onPress: opts.onConfirm },
  ]);
}
