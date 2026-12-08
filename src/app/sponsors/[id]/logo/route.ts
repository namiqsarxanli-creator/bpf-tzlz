import { sponsorLogo } from "@/lib/content";

/** A sponsor's logo. The ?v= in the URL changes with every new upload, so it can be cached long. */
export async function GET(_req: Request, ctx: RouteContext<"/sponsors/[id]/logo">) {
  const { id } = await ctx.params;
  const logo = await sponsorLogo(id);
  if (!logo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(logo.bytes), {
    headers: {
      "Content-Type": logo.type,
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
