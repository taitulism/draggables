import {measureBBox} from '../dom/helpers';

export type Edges = {top: number, right: number, bottom: number, left: number}

type Rect = Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>

export function getEdgeProximity (container: HTMLElement, rect: Rect): Edges;
export function getEdgeProximity (container: HTMLElement, x: number, y: number): Edges;
export function getEdgeProximity (container: HTMLElement, rectOrX: Rect | number, y?: number): Edges {
	const rect = typeof rectOrX === 'number'
		? {left: rectOrX, right: rectOrX, top: y!, bottom: y!}
		: rectOrX;
	const box = measureBBox(container);

	return {
		top: rect.top - box.top,
		right: box.right - rect.right,
		bottom: box.bottom - rect.bottom,
		left: rect.left - box.left,
	};
}
