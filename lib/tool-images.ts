const images = new Map<string, string[]>();

export function setToolImages(id: string, next: string[]) {
  images.set(id, next.filter((src) => src.startsWith("data:image/")));
}

export function getToolImages(id: string) {
  return images.get(id) ?? [];
}

export function clearToolImages() {
  images.clear();
}
