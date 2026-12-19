// Shrink a chosen photo in the browser and return it as a JPEG data URL. The demo
// has no file storage, so photos live in localStorage and must stay small.
export async function imageFileToDataUrl(file, maxSide = 900, type = 'image/jpeg') {
  if (!file || !String(file.type).startsWith('image/')) {
    throw new Error('Please choose an image file');
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL(type, 0.8);
}
