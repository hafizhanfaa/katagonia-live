const SIDE = 1600;
/** Batas di database 500.000 byte. */
const MOST_BYTES = 450_000;

/** Gambar dikecilkan dan ditulis ulang sebagai JPEG, jadi data tersembunyi seperti lokasi foto ikut hilang. */
export async function shrinkImage(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file);
  try {
    for (let scale = Math.min(1, SIDE / Math.max(picture.width, picture.height)); scale > 0.05; scale *= 0.7) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const pen = canvas.getContext("2d")!;
      pen.fillStyle = "#fff"; // bagian tembus pandang menjadi hitam di JPEG
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.65]) {
        const url = canvas.toDataURL("image/jpeg", quality);
        if (url.length * 0.75 <= MOST_BYTES) return url;
      }
    }
  } finally {
    picture.close();
  }
  throw new Error("Gambar terlalu besar.");
}
