import { createPortal } from 'react-dom';
import { useState, type PointerEvent } from 'react';
import { FolderOpen, PanelLeft } from 'lucide-react';
import { ClaudeLogo } from './ClaudeLogo';
import { runCommand } from '../core/commands';
import { allSidebarViews } from '../core/featureIndex';
import { baseName, useWorkspace } from '../core/workspaceStore';
import { theme } from '../theme';
import { usePeek } from '../core/usePeek';
import { useActiveView, ViewPanels } from './SidebarViews';

const RUBBER_BAND = 0.55;

/** Past a limit the sidebar keeps following the pointer, but with growing resistance. */
export function rubberBand(overshoot: number, dimension: number): number {
  return (overshoot * dimension * RUBBER_BAND) / (dimension + RUBBER_BAND * Math.abs(overshoot));
}

function previewWidth(raw: number): number {
  const { sidebarMinWidth: min, sidebarMaxWidth: max } = theme.layout;
  if (raw > max) return max + rubberBand(raw - max, max);
  if (raw < min) return min - rubberBand(min - raw, min);
  return raw;
}

/** Drag its right edge to resize, 1:1 with the pointer; past the limits it stretches, then springs back. */
function ResizeHandle({ onPreview }: { onPreview: (width: number | null) => void }) {
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = useWorkspace.getState().sidebarWidth;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    let raw = startWidth;
    const onMove = (move: globalThis.PointerEvent) => {
      raw = startWidth + (move.clientX - startX);
      onPreview(previewWidth(raw));
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      useWorkspace.getState().setSidebarWidth(raw);
      onPreview(null);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      className="absolute top-0 right-0 z-10 h-full w-1.5 cursor-col-resize"
      style={{ transform: 'translateX(50%)' }}
      onPointerDown={onPointerDown}
    />
  );
}

function BottomBar() {
  return (
    <div className="flex shrink-0 items-center gap-2 p-3">
      <button className="pill-button flex-1" aria-label="Open a new Claude terminal" title="Open a new Claude terminal (⌘T)" onClick={() => runCommand('claude.new')}>
        <ClaudeLogo size={16} />
        Claude
        <span className="keycap">⌘T</span>
      </button>
      <button
        className="pill-button w-9"
        title="Open Folder (⌘O)"
        aria-label="Open Folder"
        onClick={() => void window.vision.app.openFolderDialog()}
      >
        <FolderOpen size={16} strokeWidth={1.5} color="var(--color-text-muted)" />
      </button>
    </div>
  );
}

/**
 * The open feature's panel (files, Claude chats…), on the left next to the menu (Dani, 2026-11-28:
 * "id like to have my folders and projects on the left"). Hidden with its button (beside the menu's) or ⌘⇧\;
 * then hovering the menu's right edge slides it out.
 */
export function Sidebar() {
  const folder = useWorkspace((state) => state.folder);
  const storedWidth = useWorkspace((state) => state.sidebarWidth);
  const collapsed = useWorkspace((state) => state.sidebarCollapsed);
  const menuCollapsed = useWorkspace((state) => state.menuCollapsed);
  const [preview, setPreview] = useState<number | null>(null);
  const views = allSidebarViews();
  const [activeView] = useActiveView(views);
  const peek = usePeek(collapsed);
  const label = collapsed ? 'Show sidebar' : 'Hide sidebar';
  // Pages like To-do and Settings fill the window alone; the panels stay mounted so the file tree keeps its open folders.
  const active = views.find((view) => view.id === activeView);
  const hasPanel = Boolean(active?.component);
  const Header = active?.header;

  return (
    <>
      {collapsed && hasPanel && !menuCollapsed && <div className="edge-zone" data-side="inner" aria-hidden onPointerEnter={peek.show} onPointerLeave={peek.hideSoon} />}
      <aside
        className="sidebar side-panel"
        data-side="inner"
        data-menu-collapsed={menuCollapsed}
        data-collapsed={collapsed}
        data-peeking={peek.peeking}
        aria-label="Sidebar"
        hidden={!hasPanel}
        inert={collapsed && !peek.peeking}
        style={{ width: preview ?? storedWidth, transition: preview === null ? undefined : 'none' }}
        onPointerEnter={peek.show}
        onPointerLeave={peek.hideSoon}
      >
        <div className="side-panel-top drag-region flex h-(--title-bar-height) shrink-0 items-center gap-2 pr-3 pl-3">
          {Header ? <Header /> : <span className="title truncate" title={folder}>{baseName(folder)}</span>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ViewPanels views={views} active={activeView} />
        </div>
        {!active?.ownBottomBar && <BottomBar />}
        {!collapsed && <ResizeHandle onPreview={setPreview} />}
      </aside>
      {/* Last in the page, like the menu button: a draggable top row after it would swallow its clicks. */}
      {createPortal(
        <button
          hidden={!hasPanel}
          className="icon-button panel-toggle no-drag"
          data-side="inner"
          title={`${label} (⌘⇧\\)`}
          aria-label={label}
          aria-expanded={!collapsed}
          onClick={() => {
            peek.hide();
            useWorkspace.getState().toggleSidebar();
          }}
          onPointerEnter={peek.show}
          onPointerLeave={peek.hideSoon}
        >
          <PanelLeft size={16} strokeWidth={1.5} color="var(--color-text-muted)" />
        </button>,
        document.body,
      )}
    </>
  );
}
