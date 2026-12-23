/**
 * Your picture: a photo from your phone or computer, cut to a small square
 * here and kept in the `avatars` bucket (migration 135).
 *
 * The picture is cut down before it leaves the device, so what's stored is a
 * face about the size it's ever shown (a few KB), without the place and the
 * camera a photo carries. One per person: the last one goes once the new one
 * is on your profile.
 */
import { middleSquare, pathOf } from "@/lib/profile/picture";
import { supabase } from "@/utils/supabase/client";

const BUCKET = "avatars";
/** Twice the largest size a face is drawn at. */
const SIDE = 320;
/** Anything larger isn't a photo of a face; reading it could stall a phone. */
const TOO_LARGE = 25 * 1024 * 1024;

async function square(file: File): Promise<Blob | null> {
  // `from-image`: a phone held upright saves a sideways picture and a note to turn it.
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!picture) return null;
  const { x, y, side } = middleSquare(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(SIDE, side);
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  // A see-through picture gets paper behind it, not black.
  pen.fillStyle = "white";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(picture, x, y, side, side, 0, 0, canvas.width, canvas.height);
  picture.close();
  const as = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.86));
  const webp = await as("image/webp");
  // Safari can't write webp and hands back a png of the same picture, several times the size.
  return webp?.type === "image/webp" ? webp : as("image/jpeg");
}

/** Send a photo, and get back the address to put on the profile. */
export async function uploadPicture(me: string, file: File): Promise<{ url: string } | { problem: string }> {
  if (!file.type.startsWith("image/")) return { problem: "That isn't a picture. Choose a photo." };
  if (file.size > TOO_LARGE) return { problem: "That picture is very large. Choose one under 25 MB." };
  const blob = await square(file);
  if (!blob) return { problem: "That picture can't be read here. Try a JPEG or a PNG." };
  const path = `${me}/${Date.now()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) {
    console.error("uploadPicture:", error.message);
    return { problem: "The picture didn't upload. Check your connection and try again." };
  }
  return { url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
}

/** Everything in your folder except the one on your profile now. Best effort: a leftover file is seen by nobody. */
export async function tidyPictures(me: string, keep: string | null): Promise<void> {
  const kept = pathOf(keep);
  const { data } = await supabase.storage.from(BUCKET).list(me, { limit: 20 });
  const old = (data ?? []).map((f) => `${me}/${f.name}`).filter((p) => p !== kept);
  if (old.length) await supabase.storage.from(BUCKET).remove(old);
}
