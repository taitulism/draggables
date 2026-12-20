import {beforeEach, afterEach, describe, it, expect} from 'vitest';
import {createDragger, type DragState, type Dragger, type DraggerOptions} from '../../src';
import {createContainerElm, createDraggableElm} from '../dom-utils';
import {createMouseSimulator} from '../mouse-simulator';

describe.each([2, 0.5])('Zoomed container (scale %s)', (zoom) => {
	let wrapper: HTMLElement;
	let elm: HTMLElement;
	let contextElm: HTMLElement;
	let instance: Dragger;
	let mouse: ReturnType<typeof createMouseSimulator>;
	let dragState: DragState;

	beforeEach(() => {
		wrapper = document.createElement('div');
		wrapper.style.scale = String(zoom);
		wrapper.style.transformOrigin = '0 0';
		document.body.appendChild(wrapper);

		contextElm = createContainerElm();
		contextElm.style.position = 'relative';
		wrapper.appendChild(contextElm);

		elm = createDraggableElm();
		elm.style.position = 'absolute';
		elm.style.left = '50px';
		elm.style.top = '50px';
		contextElm.appendChild(elm);

		mouse = createMouseSimulator();
		mouse.moveToElm(elm);
	});

	afterEach(() => {
		instance.destroy();
		wrapper.remove();
		mouse.reset();
	});

	const dragWith = (target: HTMLElement, opts?: DraggerOptions) => {
		instance = createDragger(target, opts).on('dragEnd', (data) => dragState = data);
	};

	const dragBy = ([x, y]: [number, number]) => {
		mouse.down([zoom, zoom]).move([x * zoom, y * zoom]);
		mouse.up();
	};

	it('reports the delta in the element\'s own pixels', () => {
		dragWith(elm);
		dragBy([20, 30]);
		expect(dragState).toMatchObject({dx: 20, dy: 30});
	});

	it('reports left & top in the element\'s own pixels', () => {
		dragWith(elm);
		dragBy([20, 30]);
		expect(dragState).toMatchObject({left: 70, top: 80});
	});

	it('reports tx & ty in the element\'s own pixels', () => {
		elm.style.translate = '10px 20px';
		mouse.reset();
		mouse.moveToElm(elm);
		dragWith(elm, {translate: true});
		dragBy([20, 30]);
		expect(dragState).toMatchObject({tx: 30, ty: 50});
	});

	it('reports container points in the container\'s own pixels', () => {
		dragWith(elm, {container: contextElm});
		dragBy([20, 30]);
		expect(dragState).toMatchObject({startX: 51, startY: 51, x: 71, y: 81});
	});

	it('clamps the element at the far edges', () => {
		dragWith(elm, {container: contextElm, clamp: 'element'});
		dragBy([1000, 1000]);
		expect(dragState).toMatchObject({dx: 250, dy: 250, left: 300, top: 300});
	});

	it('clamps the element at the near edges', () => {
		dragWith(elm, {container: contextElm, clamp: 'element'});
		dragBy([-1000, -1000]);
		expect(dragState).toMatchObject({dx: -50, dy: -50, left: 0, top: 0});
	});

	it('clamps the element inside the container border', () => {
		contextElm.style.border = '10px solid';
		mouse.reset();
		mouse.moveToElm(elm);
		dragWith(elm, {container: contextElm, clamp: 'element'});
		dragBy([1000, 1000]);
		expect(dragState).toMatchObject({dx: 230, dy: 230});
	});

	it('clamps the pointer at the far edges', () => {
		dragWith(contextElm, {clamp: 'pointer'});
		dragBy([1000, 1000]);
		expect(dragState).toMatchObject({dx: 349, dy: 349, x: 400, y: 400});
	});

	it('clamps the pointer at the near edges', () => {
		dragWith(contextElm, {clamp: 'pointer'});
		dragBy([-1000, -1000]);
		expect(dragState).toMatchObject({dx: -51, dy: -51, x: 0, y: 0});
	});

	describe('scrolling', () => {
		let lastMove: DragState;

		const scrollBy = (scrollElm: HTMLElement, top: number) => new Promise<void>((resolve) => {
			scrollElm.addEventListener('scroll', () => resolve(), {once: true});
			scrollElm.scrollTop += top;
		});

		const dragAndHold = (opts?: DraggerOptions) => {
			instance = createDragger(elm, opts).on('dragging', (data) => lastMove = data);
			mouse.down([zoom, zoom]).move([10 * zoom, 10 * zoom]).move([0, 0]);
		};

		it('adds an ancestor scroll to the delta in the element\'s own pixels', async () => {
			wrapper.style.height = '200px';
			wrapper.style.overflow = 'auto';
			dragAndHold();
			await scrollBy(wrapper, 50);
			expect(lastMove).toMatchObject({dx: 10, dy: 60});
			mouse.up();
		});

		it('adds the container own scroll to the delta in the element\'s own pixels', async () => {
			contextElm.style.height = '200px';
			contextElm.style.overflow = 'auto';
			const filler = document.createElement('div');
			filler.style.height = '1000px';
			contextElm.appendChild(filler);
			dragAndHold({container: contextElm});
			await scrollBy(contextElm, 50);
			expect(lastMove).toMatchObject({dx: 10, dy: 60});
			mouse.up();
		});
	});
});
