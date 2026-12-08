export function media(file: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/media/${file}`;
}
