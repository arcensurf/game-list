// URL-safe handle for a game, used for the `?game=` link to whatever is on
// the monitor. Titles are unique in games.json, and slugging them keeps
// the link readable ("?game=portal-2") rather than an encoded title.
export function gameSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
