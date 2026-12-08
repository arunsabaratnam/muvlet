/** A stand-in for expo-apple-authentication in Jest. Tests set signInAsync's behaviour per case. */
export enum AppleAuthenticationScope {
  FULL_NAME = 0,
  EMAIL = 1,
}
export const signInAsync = jest.fn(async () => {
  throw Object.assign(new Error('The user canceled the authorization attempt'), { code: 'ERR_REQUEST_CANCELED' });
});
export const isAvailableAsync = jest.fn(async () => true);
