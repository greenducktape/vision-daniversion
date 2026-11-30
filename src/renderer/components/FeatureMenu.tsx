import { Fragment, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PanelLeft } from 'lucide-react';
import type { SidebarView } from '../core/feature';
import { allSidebarViews } from '../core/featureIndex';
import { usePeek } from '../core/usePeek';
import { useWorkspace } from '../core/workspaceStore';
import { HoverGlide, SelectedGlide } from './GlideHighlight';
import { useActiveView } from './SidebarViews';

function MenuRow({ view, active, onSelect }: { view: SidebarView; active: boolean; onSelect: (id: string) => void }) {
  return (
    <button
      role="tab"
      id={`view-tab-${view.id}`}
      aria-controls={`view-${view.id}`}
      aria-selected={active}
      className="menu-row"
      onClick={() => onSelect(view.id)}
    >
      <span className="menu-row-icon" aria-hidden>
        {view.icon}
      </span>
      <span className="truncate">{view.title}</span>
    </button>
  );
}

/**
 * Every feature of VISION as a Notion-style list, flush left under the traffic lights; picking one
 * shows its panel on the right. Hidden with its button or ⌘\; then hovering the left edge slides it out.
 */
export function FeatureMenu() {
  const collapsed = useWorkspace((state) => state.menuCollapsed);
  const views = allSidebarViews();
  const [activeView, pickView] = useActiveView(views);
  // A view with a panel (Finder) shows it again when it was closed (Dani, 2026-11-30: "when I click on Finder nothing happens").
  const selectView = (id: string) => {
    pickView(id);
    const workspace = useWorkspace.getState();
    if (views.find((view) => view.id === id)?.component && workspace.sidebarCollapsed) workspace.toggleSidebar();
  };
  const peek = usePeek(collapsed);
  const list = useRef<HTMLDivElement>(null);
  const label = collapsed ? 'Show menu' : 'Hide menu';
  const row = (view: SidebarView) => {
    const Section = view.menuSection;
    return (
      <Fragment key={view.id}>
        <MenuRow view={view} active={view.id === activeView} onSelect={selectView} />
        {Section && <Section />}
      </Fragment>
    );
  };

  return (
    <>
      {collapsed && <div className="edge-zone" data-side="left" aria-hidden onPointerEnter={peek.show} onPointerLeave={peek.hideSoon} />}
      <aside
        className="feature-menu side-panel"
        data-side="left"
        data-collapsed={collapsed}
        data-peeking={peek.peeking}
        aria-label="Menu"
        inert={collapsed && !peek.peeking}
        onPointerEnter={peek.show}
        onPointerLeave={peek.hideSoon}
      >
        <div className="side-panel-top drag-region h-(--title-bar-height) shrink-0" />
        <div ref={list} role="tablist" aria-orientation="vertical" aria-label="Features" className="menu-list">
          <HoverGlide list={list} rows=".menu-row" />
          <SelectedGlide list={list} rows=".menu-row[aria-selected='true']" selected={activeView} />
          {views.filter((view) => !view.pinBottom).map(row)}
          <div className="flex-1" />
          {views.filter((view) => view.pinBottom).map(row)}
        </div>
      </aside>
      {/*
        Last in the page: the window's drag areas are applied in page order, so a draggable top row that
        comes later (a page's top bar) would swallow clicks on a button placed before it.
      */}
      {createPortal(
        <button
          className="icon-button panel-toggle no-drag"
          data-side="left"
          title={`${label} (⌘\\)`}
          aria-label={label}
          aria-expanded={!collapsed}
          onClick={() => {
            peek.hide();
            useWorkspace.getState().toggleMenu();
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
