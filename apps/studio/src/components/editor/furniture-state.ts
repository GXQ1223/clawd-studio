import type { CatalogEntry } from './furniture-catalog-data';

// Shared state for catalog selection (across HTML + R3F boundary)
let _selectedCatalogItem: CatalogEntry | null = null;
let _listeners: Array<() => void> = [];

export function getSelectedCatalogItem(): CatalogEntry | null {
  return _selectedCatalogItem;
}

export function setSelectedCatalogItem(item: CatalogEntry | null): void {
  _selectedCatalogItem = item;
  _listeners.forEach((fn) => fn());
}

export function subscribeToSelection(fn: () => void): () => void {
  _listeners.push(fn);
  return () => {
    _listeners = _listeners.filter((l) => l !== fn);
  };
}
