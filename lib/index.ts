export function getClientIp(req: Request): string | null {
  return (
    req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ??
    req.headers.get("x-real-ip")
  );
}
