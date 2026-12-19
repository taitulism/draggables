import {beforeAll, beforeEach, afterEach, afterAll, describe, it, expect, vi, type Mock} from 'vitest';
import {createDragger, type Dragger} from '../../src';
import {createContainerElm, createDraggableElm} from '../dom-utils';
import {createMouseSimulator} from '../mouse-simulator';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Click suppression', () => {
	let elm: HTMLElement;
	let container: HTMLElement;
	let instance: Dragger;
	let mouse: ReturnType<typeof createMouseSimulator>;
	let onClick: Mock<(ev: MouseEvent) => void>;

	beforeAll(() => {
		container = createContainerElm();
		document.body.appendChild(container);
		mouse = createMouseSimulator();
	});

	beforeEach(() => {
		elm = createDraggableElm();
		container.appendChild(elm);
		mouse.moveToElm(elm);
		instance = createDragger(elm);
		onClick = vi.fn();
		container.addEventListener('click', onClick);
	});

	afterEach(() => {
		container.removeEventListener('click', onClick);
		instance.destroy();
		elm.remove();
		mouse.reset();
	});

	afterAll(() => {
		container.remove();
	});

	it('swallows the click that follows a drag', () => {
		mouse.down([5, 5]).move([20, 20]).up();
		expect(onClick).not.toHaveBeenCalled();
	});

	it('keeps a plain click', () => {
		mouse.down([5, 5]).up();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('swallows the click that follows a cancelled drag', () => {
		mouse.down([5, 5]).move([20, 20]);
		instance.cancelDrag();
		mouse.up();
		expect(onClick).not.toHaveBeenCalled();
	});

	it('swallows the click when released a while after Esc', async () => {
		mouse.down([5, 5]).move([20, 20]);
		window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
		await tick();
		mouse.up();
		expect(onClick).not.toHaveBeenCalled();
	});

	it('does not swallow a later click', async () => {
		mouse.down([5, 5]).move([20, 20]).up();
		await tick();
		mouse.click();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('leaves no swallower after destroy mid-drag', () => {
		mouse.down([5, 5]).move([20, 20]);
		instance.destroy();
		mouse.up();
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('leaves no swallower after destroy following a drag', () => {
		mouse.down([5, 5]).move([20, 20]).up([150, 150]);
		instance.destroy();
		mouse.click();
		expect(onClick).toHaveBeenCalledTimes(1);
	});
});
