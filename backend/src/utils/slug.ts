export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120) || "item";
}

export function uniqueSlug(base: string): string {
  return `${slugify(base)}-${Date.now().toString(36)}`;
}
