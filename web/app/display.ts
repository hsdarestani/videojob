// Display-only formatting for the isolated presentation dataset.
export function displayName(value: string) {
  return value.replace(/\s*(?:· Demo|\(Demo\))$/u, "").trim();
}
export function stageLabel(value: string) {
  const words = value.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
