import * as SecureStore from 'expo-secure-store';
import { keepRef, readRef } from './model';

const KEY = 'adrunners.page';
/** A visit to a sales person's page: the next request or question from this phone is theirs, as the site's cookie does it. */
export const visited = (handle: string, days: number) => SecureStore.setItemAsync(KEY, keepRef(handle, days)).catch(() => undefined);
export const pageRef = async (): Promise<string | undefined> => readRef(await SecureStore.getItemAsync(KEY).catch(() => null));
