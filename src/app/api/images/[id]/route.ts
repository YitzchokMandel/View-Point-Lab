import { authorize, fail } from "@/lib/api";
import { auth } from "@/lib/auth";
import { deleteImage, getVisibleImage } from "@/lib/images";

type Context = { params: Promise<{ id: string }> };

// The same answer for strangers and for missing pictures.
const missing = () => fail(404, "We can't find that picture.");

/** Shows a picture to its owner, and to people the board is shared with. */
export async function GET(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  const image = session && getVisibleImage(session.user.id, (await params).id);
  if (!image) return missing();
  // The browser keeps a copy but must ask before each use, so losing access works at once.
  const caching = { "Cache-Control": "private, no-cache", ETag: `"${image.id}"` };
  if (request.headers.get("if-none-match") === caching.ETag) return new Response(null, { status: 304, headers: caching });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": "image/webp",
      ...caching,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const { user, error } = await authorize(request);
  if (error) return error;
  const { id } = await params;
  return deleteImage(user.id, id) ? Response.json({ id }) : missing();
}
