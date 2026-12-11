/**
 * Web/PWA: bez powiadomień systemowych (iOS pokazuje je tylko po zgodzie
 * i dla push z serwera). Koniec odpoczynku sygnalizuje pasek timera w
 * aplikacji i dźwięk (`sound.web.ts`). Te same nazwy co w `notifications.ts`.
 */
export function configureNotifications() {}

export async function ensureNotificationPermission(): Promise<boolean> {
  return false;
}

export async function scheduleRestDone(_seconds: number) {}

export async function cancelRestNotification() {}
