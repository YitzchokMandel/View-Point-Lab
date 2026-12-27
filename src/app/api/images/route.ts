import { MAX_UPLOAD_BYTES, TOO_BIG } from "@/config/uploads";
import { authorize, fail } from "@/lib/api";
import { cleanImage, findTarget, type ImageTarget, MAX_IMAGES, saveImage } from "@/lib/images";

/** The request body, or null as soon as it turns out to be too big. */
async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_UPLOAD_BYTES) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  // The stated length can be wrong, so count what really arrives.
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_UPLOAD_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

const missing = () => fail(404, "We can't find that board or card. It may have been deleted.");

/** Adds a picture to ?board=ID or ?card=ID. The body is the picture file itself. */
export async function POST(request: Request) {
  const { user, error } = await authorize(request);
  if (error) return error;

  const params = new URL(request.url).searchParams;
  const cardId = params.get("card");
  const target: ImageTarget = cardId ? { cardId } : { boardId: params.get("board") ?? "" };
  if (!findTarget(user.id, target)) return missing();

  const file = await readBody(request);
  if (!file) return fail(413, TOO_BIG);
  const data = await cleanImage(file);
  if (!data) return fail(400, "We can't use that file. Choose a JPEG, PNG or WebP picture.");

  const saved = saveImage(user.id, target, data);
  if (saved === "missing") return missing();
  if (saved === "full") return fail(409, `You've reached the limit of ${MAX_IMAGES} pictures. Remove one first.`);
  return Response.json(saved);
}
