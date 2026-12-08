import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { newId } from '../log/repo';

export type PhotoSource = 'camera' | 'library';

export type PickResult =
  | { status: 'picked'; name: string }
  | { status: 'cancelled' }
  /** Camera access is off: only Settings can turn it back on. */
  | { status: 'denied' }
  /** No camera here (a simulator, some iPads). */
  | { status: 'unavailable' }
  /** The photo couldn't be kept (a full disk). */
  | { status: 'failed' };

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Plenty for a food photo, at a fraction of the full size.
  quality: 0.6,
  allowsEditing: false,
};

/** Where meal and label photos live, inside the app's documents. */
const photosFolder = () => new Directory(Paths.document, 'photos');

/** A value with a scheme is a full URI from before photos were kept by name. */
const isUri = (stored: string) => /^[a-z][a-z0-9+.-]*:/i.test(stored);

/**
 * Takes or chooses a photo and copies it into the app, returning the copy's file name. Names,
 * not full paths, are stored, because iOS moves the app's folder between installs.
 */
export async function pickPhoto(source: PhotoSource): Promise<PickResult> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: 'denied' };
  }

  let result: ImagePicker.ImagePickerResult;
  try {
    result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(OPTIONS);
  } catch {
    // A camera that won't open means there isn't one; the library failing is just a failure.
    return source === 'camera' ? { status: 'unavailable' } : { status: 'failed' };
  }
  if (result.canceled || !result.assets?.length) return { status: 'cancelled' };

  try {
    const folder = photosFolder();
    folder.create({ intermediates: true, idempotent: true });
    // Named for what it is: the library can hand back PNG or HEIC as well as JPEG.
    const format = /\.(png|heic|heif|webp|jpe?g)$/i.exec(result.assets[0].uri)?.[1].toLowerCase();
    const name = `${newId()}.${format === 'jpeg' || !format ? 'jpg' : format}`;
    await new File(result.assets[0].uri).copy(new File(folder, name));
    return { status: 'picked', name };
  } catch {
    return { status: 'failed' };
  }
}

/** The URI to show a stored photo from. */
export function photoSource(stored: string | null): string | null {
  if (!stored) return null;
  return isUri(stored) ? stored : new File(photosFolder(), stored).uri;
}

/** Removes a kept photo, if it's there. Never throws: a stray file is better than a crash. */
export function deletePhoto(stored: string | null) {
  if (!stored || isUri(stored)) return;
  try {
    const file = new File(photosFolder(), stored);
    if (file.exists) file.delete();
  } catch {
    // Nothing to do: the photo is already gone or can't be reached.
  }
}
