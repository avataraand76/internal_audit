// frontend/src/utils/images.js
// Ảnh chọn trong ImageHandler ({ file } hoặc { url: dataURL }) -> FormData để tải lên.
const MAX_SIDE = 1920;

// Thu nhỏ ảnh chụp điện thoại (4-8MB) cho nhanh; không đọc được thì gửi ảnh gốc
const shrink = async (blob) => {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const small = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return small && small.size < blob.size ? small : blob;
  } catch {
    return blob;
  }
};

export const toPhotoForm = async (images) => {
  const form = new FormData();
  for (const [index, image] of images.entries()) {
    const source = image.file || (await (await fetch(image.url)).blob());
    const blob = await shrink(source);
    form.append("photos", blob, `${index}.${blob.type === "image/png" ? "png" : "jpg"}`);
  }
  return form;
};

export const driveThumb = (fileId, width = 400) =>
  `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`;
export const driveView = (fileId) => `https://drive.google.com/file/d/${fileId}/view`;
