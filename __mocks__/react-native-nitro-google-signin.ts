/** A stand-in for react-native-nitro-google-signin in Jest. Tests set the responses per case. */
export const GoogleOneTapSignIn = {
  configure: jest.fn(),
  signIn: jest.fn(async () => ({ type: 'cancelled', data: null })),
  createAccount: jest.fn(async () => ({ type: 'cancelled', data: null })),
  presentExplicitSignIn: jest.fn(async () => ({ type: 'cancelled', data: null })),
  signOut: jest.fn(async () => {}),
};
type Response = { type: string; data?: unknown };
export const isSuccessResponse = (response: Response) => response.type === 'success';
export const isCancelledResponse = (response: Response) => response.type === 'cancelled';
export const isNoSavedCredentialFoundResponse = (response: Response) => response.type === 'noSavedCredentialFound';
