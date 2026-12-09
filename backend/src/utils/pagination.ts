export function parsePage(q: Record<string, string | undefined>) {
  const page = Math.max(1, Number(q.page || "1") || 1);
  const rawLimit = Number(q.limit || "20") || 20;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function pageMeta(page: number, limit: number, total: number) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
