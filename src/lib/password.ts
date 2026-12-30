/** What a new password needs. Older, shorter ones still sign in. */
export const MIN_PASSWORD = 8;
export const PASSWORD_HINT = `At least ${MIN_PASSWORD} characters`;
export const longEnough = (p: string) => p.length >= MIN_PASSWORD;
