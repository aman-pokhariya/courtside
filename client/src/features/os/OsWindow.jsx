// One AmanOS window (Part 20): a title bar you can drag, three buttons, a
// resize corner, and the app inside.
//
// Dragging uses pointer events, which work for mouse, pen and touch alike.
// setPointerCapture keeps sending moves to the title bar even when the pointer
// races ahead of the window, so a fast drag never "drops" it.
import { createElement, useRef } from 'react';
import { FiMaximize2, FiMinus, FiX } from 'react-icons/fi';
import { APPS, DOCK_SPACE, MENU_BAR_HEIGHT } from './windowManager.js';

function TrafficLight({ color, label, icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={(event) => event.stopPropagation()}
      aria-label={label}
      title={label}
      className={`group/light grid size-3.5 place-items-center rounded-full ${color} text-black/60`}
    >
      {createElement(icon, { className: 'size-2.5 opacity-0 transition group-hover/light:opacity-100 group-focus-visible/light:opacity-100', 'aria-hidden': true })}
    </button>
  );
}

export default function OsWindow({ win, active, dispatch, forceMaximized, children }) {
  const drag = useRef(null);
  const maximized = win.maximized || forceMaximized;

  const startDrag = (event, kind) => {
    if (event.button !== 0 || (kind === 'move' && maximized)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { kind, startX: event.clientX, startY: event.clientY, x: win.x, y: win.y, width: win.width, height: win.height };
  };

  const onDrag = (event) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.startX;
    const dy = event.clientY - start.startY;
    if (start.kind === 'move') dispatch({ type: 'move', id: win.id, x: start.x + dx, y: start.y + dy });
    else dispatch({ type: 'resize', id: win.id, width: start.width + dx, height: start.height + dy });
  };

  const endDrag = () => {
    drag.current = null;
  };

  const box = maximized
    ? { left: 0, top: MENU_BAR_HEIGHT, width: '100%', height: `calc(100% - ${MENU_BAR_HEIGHT + DOCK_SPACE}px)` }
    : { left: win.x, top: win.y, width: win.width, height: win.height };

  return (
    <section
      role="dialog"
      aria-label={win.title}
      className={`absolute flex flex-col overflow-hidden border shadow-2xl transition-[box-shadow,border-color] ${maximized ? 'rounded-none' : 'rounded-xl'} ${
        active ? 'border-white/20 shadow-black/50' : 'border-white/10 shadow-black/30'
      } ${win.minimized ? 'hidden' : 'animate-[window-in_0.18s_ease-out]'}`}
      style={{ ...box, zIndex: win.z }}
      onPointerDown={() => !active && dispatch({ type: 'focus', id: win.id })}
    >
      {/* The title bar. Double-click it to fill the screen. */}
      <header
        className={`flex h-10 shrink-0 cursor-default items-center gap-3 border-b border-white/10 px-3.5 select-none ${active ? 'bg-ink-800/95' : 'bg-ink-850/95'} backdrop-blur-xl`}
        onPointerDown={(event) => startDrag(event, 'move')}
        onPointerMove={onDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => !forceMaximized && dispatch({ type: 'toggleMaximize', id: win.id })}
      >
        <div className="flex gap-2">
          <TrafficLight color="bg-coral" label="Close" icon={FiX} onClick={() => dispatch({ type: 'close', id: win.id })} />
          <TrafficLight color="bg-accent" label="Minimize" icon={FiMinus} onClick={() => dispatch({ type: 'minimize', id: win.id })} />
          {!forceMaximized && <TrafficLight color="bg-sea" label={maximized ? 'Restore size' : 'Fill the screen'} icon={FiMaximize2} onClick={() => dispatch({ type: 'toggleMaximize', id: win.id })} />}
        </div>
        <p className={`flex min-w-0 flex-1 items-center justify-center gap-2 pr-14 text-sm ${active ? 'text-ink-100' : 'text-ink-400'}`}>
          {createElement(APPS[win.app].icon, { className: 'size-3.5 shrink-0', 'aria-hidden': true })}
          <span className="truncate">{win.title}</span>
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-auto bg-ink-900/95 backdrop-blur-xl">{children}</div>

      {/* The resize corner */}
      {!maximized && (
        <div
          aria-hidden="true"
          className="absolute right-0 bottom-0 size-4 cursor-nwse-resize"
          onPointerDown={(event) => {
            event.stopPropagation();
            dispatch({ type: 'focus', id: win.id });
            startDrag(event, 'resize');
          }}
          onPointerMove={onDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      )}
    </section>
  );
}
