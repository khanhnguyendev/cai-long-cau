// QR target: /werewolf/j/ABC123 → player page
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return Response.redirect(new URL(`/werewolf/r/${clean}/play`, req.url), 307);
}
