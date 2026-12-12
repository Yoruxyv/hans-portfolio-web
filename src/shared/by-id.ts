/** Look up a page control without treating its ID as a CSS selector. */
export function byId(id: string) {
  return document.getElementById(id);
}
