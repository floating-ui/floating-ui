import type {VirtualElement} from '../types';

export function getClientRects(element: Element | VirtualElement) {
  return Array.from(element.getClientRects?.() || []);
}
