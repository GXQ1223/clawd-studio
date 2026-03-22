import type { SwipeQueueItem } from '@/stores/types';

export interface CategoryCardProps {
  item: SwipeQueueItem;
}

/** Extract a typed array from generationParams with a fallback */
export function getParam<T>(item: SwipeQueueItem, key: string, fallback: T): T {
  if (
    item.generationParams &&
    typeof item.generationParams === 'object' &&
    key in item.generationParams
  ) {
    return item.generationParams[key] as T;
  }
  return fallback;
}

export interface ColorSwatch {
  hex: string;
  name: string;
}

export interface RoomLabel {
  name: string;
  x: number; // 0-100 percent
  y: number; // 0-100 percent
}

export interface FlowArrow {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
}
