import { authorize, fail } from "@/lib/api";
import { auth } from "@/lib/auth";
import { deleteImage, getImage } from "@/lib/images";

type Context = { params: Promise<{ id: string }> };

// The same answer for strangers and for missing pictures.
const missing = () => fail(404, "We can't find that picture.");

/** Shows a picture to its owner only. */
export async function GET(request: Request, { params }: Context) {
  const session = await auth.api.getSession({ headers: request.headers });
  const image = session && getImage(session.user.id, (await params).id);
  if (!image) return missing();
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=3600",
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
