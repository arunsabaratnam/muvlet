import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { deletePhoto, photoSource, pickPhoto } from './photos';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const picker = jest.mocked(ImagePicker);
const photosFolder = () => new Directory(Paths.document, 'photos');
const taken = { canceled: false, assets: [{ uri: 'file:///tmp/camera/shot.jpg' }] } as never;

beforeEach(() => {
  jest.resetAllMocks();
  picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as never);
  new File('file:///tmp/camera/shot.jpg').create();
});

test('a photo from the camera is copied into the app and kept by name', async () => {
  picker.launchCameraAsync.mockResolvedValue(taken);
  const result = await pickPhoto('camera');
  expect(result).toEqual({ status: 'picked', name: expect.stringMatching(/^[a-z0-9-]+\.jpg$/) });
  const name = (result as { name: string }).name;
  expect(new File(photosFolder(), name).exists).toBe(true);
  expect(picker.launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({ quality: 0.6 }));
});

test('choosing from photos needs no camera permission', async () => {
  picker.launchImageLibraryAsync.mockResolvedValue(taken);
  expect((await pickPhoto('library')).status).toBe('picked');
  expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
});

test('cancelling picks nothing', async () => {
  picker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null } as never);
  expect(await pickPhoto('camera')).toEqual({ status: 'cancelled' });
});

test('a refused camera gives denied without opening it', async () => {
  picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as never);
  expect(await pickPhoto('camera')).toEqual({ status: 'denied' });
  expect(picker.launchCameraAsync).not.toHaveBeenCalled();
});

test("a camera that can't open (a simulator) gives unavailable", async () => {
  picker.launchCameraAsync.mockRejectedValue(new Error('Camera not available on simulator'));
  expect(await pickPhoto('camera')).toEqual({ status: 'unavailable' });
});

test("a photo that can't be copied (a full disk) gives failed", async () => {
  picker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///tmp/camera/missing.jpg' }],
  } as never);
  expect(await pickPhoto('library')).toEqual({ status: 'failed' });
});

test('photoSource turns a name into a file in the photos folder and leaves full URIs alone', () => {
  expect(photoSource('abc.jpg')).toBe(new File(photosFolder(), 'abc.jpg').uri);
  expect(photoSource('file:///elsewhere/x.jpg')).toBe('file:///elsewhere/x.jpg');
  expect(photoSource(null)).toBeNull();
});

test('deletePhoto removes the file and never throws', () => {
  photosFolder().create({ intermediates: true, idempotent: true });
  const file = new File(photosFolder(), 'old.jpg');
  file.create();
  deletePhoto('old.jpg');
  expect(file.exists).toBe(false);
  expect(() => deletePhoto('never-there.jpg')).not.toThrow();
  expect(() => deletePhoto(null)).not.toThrow();
});

test("a library that fails to open gives failed, not \"no camera\"", async () => {
  picker.launchImageLibraryAsync.mockRejectedValue(new Error('picker error'));
  expect(await pickPhoto('library')).toEqual({ status: 'failed' });
});

test('a PNG from the library keeps its .png name', async () => {
  new File('file:///tmp/library/shot.PNG').create();
  picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///tmp/library/shot.PNG' }] } as never);
  const result = await pickPhoto('library');
  expect(result).toEqual({ status: 'picked', name: expect.stringMatching(/^[a-z0-9-]+\.png$/) });
});

test('the file stand-in refuses a second create without idempotent, as the real one does', () => {
  const folder = new Directory(Paths.document, 'twice');
  folder.create();
  expect(() => folder.create()).toThrow();
  expect(() => folder.create({ idempotent: true })).not.toThrow();
});
