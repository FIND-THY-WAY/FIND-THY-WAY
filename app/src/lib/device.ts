import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

/**
 * Anonymous, random per-install id. Lets riders see the status of their own reports
 * without an account; contains no personal information.
 */
let cached: Promise<string> | null = null;
export function getDeviceId(): Promise<string> {
  cached ??= (async () => {
    const existing = await AsyncStorage.getItem('mate.device').catch(() => null);
    if (existing) return existing;
    const id = Crypto.randomUUID().replace(/-/g, '');
    await AsyncStorage.setItem('mate.device', id).catch(() => {});
    return id;
  })();
  return cached;
}
