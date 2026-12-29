// Plain words for the Firebase error codes admins will see most
const FCM_ERROR_TEXT: Record<string, string> = {
  "messaging/registration-token-not-registered": "App uninstalled or reinstalled (device removed)",
  "messaging/invalid-registration-token": "Invalid device token (device removed)",
  "messaging/invalid-argument": "Firebase rejected the message or the device token",
  "messaging/mismatched-credential": "Token from another Firebase project",
  "messaging/internal-error": "Firebase internal error (temporary)",
  "messaging/server-unavailable": "Firebase unavailable (temporary)",
  "messaging/quota-exceeded": "Sending quota exceeded",
  "messaging/third-party-auth-error": "Apple push (APNs) rejected it",
  "app/invalid-credential": "Server's Firebase credentials rejected",
};

export const fcmErrorText = (code: string) => FCM_ERROR_TEXT[code] || code;
