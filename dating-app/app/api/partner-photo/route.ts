import { ApiError } from "pereval-dating";
import { acceptsPhoto, connect, session } from "../../pereval";

export async function GET(request: Request) {
  const viewer = await session();
  const query = new URL(request.url).searchParams;
  const peer = query.get("peer") ?? "";
  const key = query.get("key") ?? "";
  const proof = query.get("proof") ?? "";
  const headers = {
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "X-Content-Type-Options": "nosniff",
  };
  if (!viewer || !process.env.PEREVAL_API_KEY || !acceptsPhoto(viewer, peer, key, proof))
    return new Response(null, { status: 404, headers });
  try {
    const client = await connect();
    const photo = await client.photos.browse(viewer, peer, key);
    return new Response(new Uint8Array(photo.bytes), {
      headers: { ...headers, "Content-Type": photo.contentType },
    });
  } catch (error) {
    return new Response(null, { status: error instanceof ApiError && error.status === 404 ? 404 : 502, headers });
  }
}
