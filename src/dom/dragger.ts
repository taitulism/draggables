import {Drag, type DragPosition} from '../core/Drag';
import type {
	DragState,
	DragEventHandler,
	DragEventName,
	DraggerOptions,
	Handlers,
	Active,
	ReleaseData,
} from './types';
import {
	assertName,
	clampMove,
	measureBBox,
	measureZoom,
	toUnscaledPosition,
	toUnscaledContainerPoints,
	measureClampBox,
	measureAnchoredBBox,
	measureScrollAnchor,
	measureScrollDelta,
	compensateScroll,
	readTranslate,
	resolveContainer,
	toContainerPoints,
	createTargetResolver,
	createClickSwallower,
	toTranslate,
} from './helpers';

export function createDragger<const O extends DraggerOptions = object> (
	contextElm: HTMLElement,
	opts: O & DraggerOptions = {} as O,
) {
	const resolveTarget = createTargetResolver(contextElm, opts);
	const core = new Drag({threshold: opts.threshold});
	let handlers: Handlers<O> = {};
	let active: Active | undefined;
	const clickSwallower = createClickSwallower();

	const unbind = () => {
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', onUp);
		window.removeEventListener('pointercancel', onCancel);
		window.removeEventListener('keydown', onKey);
		window.removeEventListener('scroll', onScroll, true);
		active = undefined;
	};

	const emit = (name: DragEventName, ev: PointerEvent, activeDrag: Active, rawPos: DragPosition) => {
		const {elm, grip, startLeft, startTop} = activeDrag;
		const pos = compensateScroll(rawPos, activeDrag.scrollDelta);
		const move = clampMove(activeDrag, pos, activeDrag.scrollDelta);
		const localMove = toUnscaledPosition(move, activeDrag.zoom);
		const localPos = toUnscaledPosition(pos, activeDrag.zoom);

		(handlers[name] as DragEventHandler<O> | undefined)?.({
			ev,
			elm,
			grip,
			dx: localMove.dx,
			dy: localMove.dy,
			rawDx: localPos.dx,
			rawDy: localPos.dy,
			left: startLeft + localMove.dx,
			top: startTop + localMove.dy,
			...toUnscaledContainerPoints(toContainerPoints(activeDrag, move), activeDrag.containerZoom),
			...toTranslate(activeDrag, localMove),
		} as DragState<O>);
	};

	const toReleaseData = ({elm, grip, startLeft, startTop, startTranslate}: Active) => ({
		elm,
		grip,
		startLeft,
		startTop,
		...(startTranslate && {startTx: startTranslate.x, startTy: startTranslate.y}),
	} as ReleaseData<O>);

	const onDown = (ev: PointerEvent) => {
		if (active) return;

		const dragTarget = resolveTarget(ev);
		if (!dragTarget) return;

		const {elm, grip} = dragTarget;
		core.start(ev.clientX, ev.clientY);
		const containerElm = resolveContainer(contextElm, elm, opts);
		active = {
			elm,
			grip,
			pointerId: ev.pointerId,
			startX: ev.clientX,
			startY: ev.clientY,
			startLeft: elm.offsetLeft,
			startTop: elm.offsetTop,
			startTranslate: opts.translate ? readTranslate(elm) : null,
			zoom: measureZoom(elm.parentElement ?? elm),
			containerZoom: measureZoom(containerElm),
			clampBox: opts.clamp ? measureClampBox(elm, ev, opts.clamp) : null,
			containerElm,
			containerBBox: measureBBox(containerElm),
			scrollAnchor: measureScrollAnchor(containerElm),
			scrollDelta: {shiftX: 0, shiftY: 0, ownX: 0, ownY: 0},
			lastEv: ev,
		};

		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
		if (opts.cancelOnEsc ?? true) window.addEventListener('keydown', onKey);
		window.addEventListener('scroll', onScroll, true);

		emit('grab', ev, active, {dx: 0, dy: 0, x: ev.clientX, y: ev.clientY});
	};

	const onMove = (ev: PointerEvent) => {
		if (!active || active.cancelled || ev.pointerId !== active.pointerId) return;

		active.lastEv = ev;
		const move = core.move(ev.clientX, ev.clientY);
		if (!move) return;

		const {isStart, ...pos} = move;
		emit(isStart ? 'dragStart' : 'dragging', ev, active, pos);
	};

	const onUp = (ev: PointerEvent) => {
		if (!active || ev.pointerId !== active.pointerId) return;

		if (active.cancelled) {
			unbind();
			clickSwallower.swallow();
			return;
		}

		const activeDrag = active;
		const pos = core.end(ev.clientX, ev.clientY);
		unbind();
		if (pos) {
			clickSwallower.swallow();
			emit('dragEnd', ev, activeDrag, pos);
		}
		handlers.release?.(toReleaseData(activeDrag));
	};

	const onScroll = () => {
		if (!active || active.cancelled) return;

		active.scrollDelta = measureScrollDelta(active);
		instance.update();
	};

	const onCancel = () => {
		instance.cancelDrag();
		unbind();
	};

	const onKey = (ev: KeyboardEvent) => {
		if (ev.key === 'Escape') instance.cancelDrag();
	};

	contextElm.addEventListener('pointerdown', onDown);

	const instance: Dragger<O> = {
		on<N extends DragEventName> (name: N, handler: NonNullable<Handlers<O>[N]>) {
			assertName(name);
			handlers[name] = handler;

			return instance;
		},

		off (name: DragEventName) {
			assertName(name);
			handlers[name] = undefined;
			return instance;
		},

		refreshContainerBounds () {
			if (active) active.containerBBox = measureAnchoredBBox(active);

			return instance;
		},

		update () {
			if (active) onMove(active.lastEv);

			return instance;
		},

		cancelDrag () {
			if (!active || active.cancelled) return instance;

			const data = toReleaseData(active);
			const wasDragging = core.cancel();

			if (wasDragging) active.cancelled = true;
			else unbind();

			if (wasDragging) {
				handlers.dragCancel?.(data);
			}
			handlers.release?.(data);

			return instance;
		},

		destroy () {
			instance.cancelDrag();
			unbind();
			clickSwallower.dispose();
			contextElm.removeEventListener('pointerdown', onDown);
			handlers = {};
		},
	};

	return instance;
}

export type Dragger<O extends DraggerOptions = DraggerOptions> = {
	on<N extends DragEventName> (name: N, handler: NonNullable<Handlers<O>[N]>): Dragger<O>
	off (name: DragEventName): Dragger<O>
	refreshContainerBounds (): Dragger<O>
	update (): Dragger<O>
	cancelDrag (): Dragger<O>
	destroy (): void
}
