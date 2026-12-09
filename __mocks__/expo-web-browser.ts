/** A stand-in for expo-web-browser in Jest: the sheet is dismissed unless a test says otherwise. */
export const openAuthSessionAsync = jest.fn(async () => ({ type: 'dismiss' }));
export const maybeCompleteAuthSession = jest.fn(() => ({ type: 'failed' }));
