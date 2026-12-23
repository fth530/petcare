import { Alert, AlertButton, Platform } from 'react-native';

type Ask = (message: string) => boolean;
type Tell = (message: string) => void;

/**
 * React Native Web ships Alert.alert as an empty function, so in the web build every delete
 * button, every "are you sure?" and every validation message did nothing. This stands in for it
 * with the browser's own boxes: a message with one button (or none) becomes an alert, and a
 * question becomes a confirm box whose OK runs the first button that isn't Cancel.
 */
export function makeWebAlert(ask: Ask, tell: Tell) {
  return (title: string, message?: string, buttons?: AlertButton[]): void => {
    const text = message ? `${title}\n\n${message}` : title;
    const list = buttons ?? [];
    if (list.length <= 1) {
      tell(text);
      list[0]?.onPress?.();
      return;
    }
    const cancel = list.find((b) => b.style === 'cancel');
    const action = list.find((b) => b !== cancel);
    if (ask(text)) action?.onPress?.();
    else cancel?.onPress?.();
  };
}

export function installWebAlert(): void {
  if (Platform.OS !== 'web') return;
  const g = globalThis as { confirm?: Ask; alert?: Tell };
  if (!g.confirm || !g.alert) return;
  Alert.alert = makeWebAlert((m) => g.confirm!(m), (m) => g.alert!(m)) as typeof Alert.alert;
}
