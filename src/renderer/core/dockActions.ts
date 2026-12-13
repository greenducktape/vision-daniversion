import type { DockviewApi, DockviewGroupPanel, IDockviewPanel } from 'dockview-react';
import type { TabParams } from './feature';
import { allDefaultPanels, findTabType, tabTypeForFile } from './featureIndex';
import { baseName, useWorkspace } from './workspaceStore';
import { imageExtension, videoExtension } from '../../shared/markdownImages';

let dockApi: DockviewApi | null = null;
const readyListeners: Array<(api: DockviewApi) => void> = [];

export function setDockApi(api: DockviewApi | null): void {
  dockApi = api;
  if (api) for (const listener of readyListeners) listener(api);
}

/** Runs `listener` with the dock once it exists (right away if it already does). */
export function onDockReady(listener: (api: DockviewApi) => void): void {
  readyListeners.push(listener);
  if (dockApi) listener(dockApi);
}

export function getDockApi(): DockviewApi | null {
  return dockApi;
}

export function fileTabId(path: string): string {
  return `file:${path}`;
}

function tabTypeOf(panel: IDockviewPanel): string {
  return panel.view.contentComponent;
}

/** Tab types like Claude keep to their own pane; files don't open next to them. */
function keepsOwnGroup(panel: IDockviewPanel): boolean {
  return findTabType(tabTypeOf(panel))?.ownGroup === true;
}

function groupIsForFiles(group: DockviewGroupPanel): boolean {
  return !group.panels.some(keepsOwnGroup);
}

/** Files open in the active pane, or the first pane that isn't Claude's. */
function targetGroupForFiles(api: DockviewApi): DockviewGroupPanel | undefined {
  const active = api.activeGroup;
  if (active && groupIsForFiles(active)) return active;
  return api.groups.find(groupIsForFiles);
}

/** Opens a tab where files open (focusing it if it is already open): the files' pane, or right of Claude (Dani, 2026-12-13, like Workbench). */
export function openPageTab(id: string, tabType: string, title: string, params: TabParams = {}): void {
  const api = dockApi;
  if (!api) return;
  const existing = api.getPanel(id);
  if (existing) {
    existing.api.setActive();
    return;
  }
  const group = targetGroupForFiles(api);
  const sidePanel = api.panels.find(keepsOwnGroup);
  const base = { id, component: tabType, title, params, renderer: 'always' as const };
  if (group) api.addPanel({ ...base, position: { referenceGroup: group } });
  else if (sidePanel) api.addPanel({ ...base, position: { referencePanel: sidePanel, direction: 'right' } });
  else api.addPanel(base);
}

export function openFile(path: string): void {
  // A file outside the open folder can't be read in a tab: pictures and videos still play there, anything else shows in Quick Look.
  const folder = useWorkspace.getState().folder;
  const outside = !folder || (path !== folder && !path.startsWith(`${folder}/`));
  if (outside && !imageExtension(path) && !videoExtension(path)) {
    window.vision.quickLook.toggle(path);
    return;
  }
  const tabType = tabTypeForFile(path);
  if (tabType) openPageTab(fileTabId(path), tabType, baseName(path), { path });
}

/**
 * Opens a tab of a type that keeps its own pane (like Claude): next to its siblings,
 * or in a new pane left of the files, so the chat sits in the middle and previews on the right.
 */
export function openOwnGroupPanel(tabType: string, id: string, title: string, params: TabParams = {}): void {
  const api = dockApi;
  if (!api) return;
  const sibling = api.panels.find((panel) => tabTypeOf(panel) === tabType);
  const base = { id, component: tabType, title, params, renderer: 'always' as const };
  if (sibling) api.addPanel({ ...base, position: { referenceGroup: sibling.group } });
  else if (api.groups[0]) api.addPanel({ ...base, position: { referenceGroup: api.groups[0], direction: 'left' } });
  else api.addPanel(base);
}

/** Closes a tab after asking its feature (e.g. "Close without saving?"). */
export async function requestClosePanel(panel: IDockviewPanel | undefined): Promise<void> {
  if (!panel) return;
  const tabType = findTabType(tabTypeOf(panel));
  if (!tabType || !tabType.closable) return;
  const params = (panel.params ?? {}) as TabParams;
  if (tabType.canClose && !(await tabType.canClose(params))) return;
  panel.api.close();
  tabType.onClosed?.(params);
}

export function closeActivePanel(): void {
  void requestClosePanel(dockApi?.activePanel);
}

export function closePanelById(id: string): void {
  void requestClosePanel(dockApi?.getPanel(id));
}

/** Params of the active tab when it is of the given type. */
export function activeParams(tabType: string): TabParams | null {
  const panel = dockApi?.activePanel;
  if (!panel || tabTypeOf(panel) !== tabType) return null;
  return (panel.params ?? {}) as TabParams;
}

export function focusPanel(id: string): void {
  dockApi?.getPanel(id)?.api.setActive();
}

export function setPanelTitle(id: string, title: string): void {
  const panel = dockApi?.getPanel(id);
  if (panel && panel.title !== title) panel.api.setTitle(title);
}

/** Closes the tab of a file without asking (used after the file was deleted or renamed). */
export function closeFileTab(path: string): void {
  const panel = dockApi?.getPanel(fileTabId(path));
  if (!panel) return;
  const params = (panel.params ?? {}) as TabParams;
  panel.api.close();
  findTabType(tabTypeOf(panel))?.onClosed?.(params);
}

/** First launch in a folder: open the default tabs (one Claude session). */
export function openDefaultPanels(): void {
  for (const panel of allDefaultPanels()) {
    if (!dockApi?.getPanel(panel.id)) openOwnGroupPanel(panel.tabType, panel.id, panel.title);
  }
}

function leftEdge(group: DockviewGroupPanel): number {
  return group.element.getBoundingClientRect().left;
}

/**
 * Layouts saved before 2026-12-13 had the files left of Claude. Moves those panes right of the chat,
 * so the chat stays in the middle and previews open on the right (Dani, after Workbench).
 */
export function keepFilesRightOfClaude(api: DockviewApi): void {
  const claudeGroup = api.groups.find((group) => group.panels.some(keepsOwnGroup));
  if (!claudeGroup) return;
  const leftOfChat = api.groups.filter((group) => groupIsForFiles(group) && group.panels.length > 0 && leftEdge(group) < leftEdge(claudeGroup));
  for (const group of leftOfChat) {
    const [first, ...rest] = [...group.panels];
    if (!first) continue;
    first.api.moveTo({ group: claudeGroup, position: 'right' });
    for (const panel of rest) panel.api.moveTo({ group: first.group, position: 'center' });
  }
}
