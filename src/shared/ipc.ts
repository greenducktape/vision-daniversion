/** Types shared by the main process, the preload bridge and the renderer. */
import type { CalendarState, NewEventInput } from './calendar';
import type { FocusAction, FocusState } from './focus';
import type { Glance } from './glance';
import type { PlanSettings, PlanState } from './plan';
import type { ContentState, Platform } from './content';
import type { SearchHit } from './fileSearch';
import type { InboxMessage } from './inbox';
import type { TodoChange, TodoItem, TodoStatus } from './todos';
import type { ProjectsApi } from './projects';
import type { CommentsApi } from './comments';
import { PROJECT_CHANNELS } from './projectChannels';
import { APPS_CHANNELS, type AppsApi } from './apps';
import { QUICK_LOOK_CHANNELS, type QuickLookApi } from './quickLook'; import { SHELL_RUN_CHANNELS, type ShellRunApi } from './shellRun';
import type { Database } from './databases';
import type { Page } from './pages';
import type { AgentsApi, RoutinesApi } from './agentsIpc';
import type { ChatEventMessage, ChatExitMessage, ChatOutgoing, ChatStartOptions, ChatStartResult, PastConversation } from './claudeChat';

/** What windows need to draw focus: the state (to-do rows count on their own), the glance, and whether the island is on. */
export interface FocusView {
  state: FocusState;
  glance: Glance;
  island: boolean;
}

/** What the island window gets: the view, and where it sits (wrapped around a notch, or at the top center). */
export interface IslandUpdate {
  view: FocusView;
  notch: boolean;
  /** Height of the macOS menu bar on that screen, in points. */
  menuBar: number;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** Where a path Claude mentioned leads (see `fs.locate`). */
export interface LocatedPath {
  path: string;
  isDirectory: boolean;
}

export interface DirEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isHidden: boolean;
}

export type ReadFileResult =
  | { kind: 'text'; content: string }
  | { kind: 'binary' }
  | { kind: 'tooLarge'; sizeBytes: number }
  | { kind: 'error'; message: string };

/** What the renderer saves per folder: the dockview layout and sidebar state. */
export interface FolderLayout {
  dock: unknown;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  /** The feature menu on the left (Workspace, To-do, Boards…). The sidebar is the open feature's panel on the right. */
  menuCollapsed: boolean;
  showHidden: boolean;
}

export interface BootState {
  folder: string | null;
  /** The view to show first: Projects when VISION has just started (Dani, 2026-11-30), none after switching folders. */
  startView: string | null;
  folderExists: boolean;
  recentFolders: string[];
  layout: FolderLayout | null;
}

export type { FsChangeEvent, PtyStartResult } from './ipcTypes';
import type { FsChangeEvent, PtyStartResult } from './ipcTypes';

export interface PtyDataEvent {
  id: number;
  data: string;
}

export interface PtyExitEvent {
  id: number;
  exitCode: number;
}

/** Commands the main process sends to a window (from the app menu). */
export type MenuCommandId = 'editor.save' | 'tab.close' | 'view.toggleHidden' | 'view.toggleMenu' | 'view.toggleSidebar';

export type Unsubscribe = () => void;

export interface VisionApi {
  app: {
    getBootState(): Promise<BootState>;
    openFolderDialog(): Promise<void>;
    /** `here`: switch this window to the folder (unless it has unsaved files) instead of opening another window. */
    openFolder(path: string, options?: { here?: boolean }): Promise<Result<void>>;
    removeRecent(path: string): Promise<string[]>;
    /** The Finder view's pinned folders. */
    pinnedFolders(): Promise<string[]>;
    setPinnedFolders(paths: string[]): Promise<string[]>;
    /** Asks for a folder and pins it. */
    pinFolderDialog(): Promise<string[]>;
    saveLayout(layout: FolderLayout): void;
    setDirtyFiles(paths: string[]): void;
    /** Light or dark for macOS's own parts (the frosted glass behind the menus, native menus), following the theme. */
    setScheme(scheme: 'light' | 'dark'): void;
    onMenuCommand(callback: (id: MenuCommandId) => void): Unsubscribe;
    pathForFile(file: File): string;
  };
  fs: {
    listDir(path: string): Promise<Result<DirEntry[]>>;
    /** Files ending in `extension` anywhere in the folder, skipping hidden folders and node_modules. */
    findFiles(root: string, extension: string): Promise<Result<string[]>>;
    /** Starts a real macOS drag of these files or folders (to Finder, Google Drive, any app). */
    startDrag(paths: string[]): void;
    /** Opens Finder with this file or folder selected. */
    revealInFinder(path: string): void;
    /** Files and folders in the open folder whose path contains every word of `query`, best first (at most 100). */
    search(query: string): Promise<Result<SearchHit[]>>;
    /** The file or folder a name or path Claude mentioned points at, inside the open folder, or null. */
    locate(mention: string): Promise<LocatedPath | null>;
    readFile(path: string): Promise<ReadFileResult>;
    writeFile(path: string, content: string): Promise<Result<void>>;
    /** Saves image bytes in the `images/` folder next to a note; returns the new file's path. */
    saveImage(notePath: string, bytes: Uint8Array, ext: string): Promise<Result<string>>;
    /** Copies a video file (by path) or pasted video bytes into `videos/` next to a board; returns the new file's path. */
    saveVideo(boardPath: string, source: string | Uint8Array, ext: string): Promise<Result<string>>;
    createFile(parentDir: string, name: string): Promise<Result<string>>;
    createDir(parentDir: string, name: string): Promise<Result<string>>;
    rename(path: string, newName: string): Promise<Result<string>>;
    /** Moves a file or folder into another folder, keeping its name; returns its new path. Never overwrites. */
    move(path: string, targetDir: string): Promise<Result<string>>;
    /** When each file was last changed (ms since 1970); files that can't be read are left out. */
    modifiedTimes(paths: string[]): Promise<Result<Record<string, number>>>;
    trash(path: string): Promise<Result<void>>;
    confirmTrash(name: string): Promise<boolean>;
    confirmDiscard(name: string): Promise<boolean>;
    watch(paths: string[]): void;
    onChange(callback: (event: FsChangeEvent) => void): Unsubscribe;
  };
  pty: {
    /** With a session id, the terminal continues that conversation (`claude --resume`). */
    start(cols: number, rows: number, resumeSessionId?: string): Promise<PtyStartResult>;
    write(id: number, data: string): void;
    resize(id: number, cols: number, rows: number): void;
    kill(id: number): void;
    onData(callback: (event: PtyDataEvent) => void): Unsubscribe;
    onExit(callback: (event: PtyExitEvent) => void): Unsubscribe;
  };
  inbox: {
    list(): Promise<InboxMessage[]>;
    /** Each returns the whole inbox after the change. */
    add(text: string): Promise<InboxMessage[]>;
    setDone(id: string, done: boolean): Promise<InboxMessage[]>;
    remove(id: string): Promise<InboxMessage[]>;
    /** Fires in every window when any window changes the inbox. */
    onChange(callback: (messages: InboxMessage[]) => void): Unsubscribe;
  };
  projects: ProjectsApi;
  comments: CommentsApi;
  apps: AppsApi;
  quickLook: QuickLookApi;
  shell: ShellRunApi;
  todos: {
    list(): Promise<TodoItem[]>;
    /** Each returns the whole list after the change. */
    add(text: string, status?: TodoStatus): Promise<TodoItem[]>;
    update(id: string, change: TodoChange): Promise<TodoItem[]>;
    remove(id: string): Promise<TodoItem[]>;
    /** Fires in every window when any window changes the list. */
    onChange(callback: (todos: TodoItem[]) => void): Unsubscribe;
  };
  databases: {
    list(): Promise<Database[]>;
    /** Saves one database (new or changed); returns every database after the change. */
    save(database: Database): Promise<Database[]>;
    remove(id: string): Promise<Database[]>;
    /** Fires in every window when any window changes a database. */
    onChange(callback: (databases: Database[]) => void): Unsubscribe;
  };
  pages: {
    list(): Promise<Page[]>;
    /** Saves one page (new or changed); returns every page after the change. */
    save(page: Page): Promise<Page[]>;
    /** Deletes the page and every page under it. */
    remove(id: string): Promise<Page[]>;
    onChange(callback: (pages: Page[]) => void): Unsubscribe;
  };
  calendar: {
    /** Upcoming events from every signed-in account; `force` skips the few-minute cache (refresh button). */
    state(force?: boolean): Promise<CalendarState>;
    /** Events between two times (the calendar page's week), at most two months. */
    range(from: number, to: number, force?: boolean): Promise<CalendarState>;
    /** Saves the Google Cloud client (Client ID and secret) VISION signs in with. */
    setClient(id: string, secret: string): Promise<CalendarState>;
    /** Opens Google's sign-in in the browser; adds the account (or signs it in again). */
    signIn(): Promise<CalendarState>;
    /** Stops waiting for Google (the sign-in then answers with "Sign-in cancelled."). */
    cancelSignIn(): void;
    signOut(email: string): Promise<CalendarState>;
    setVisible(calendarKey: string, visible: boolean): Promise<CalendarState>;
    createEvent(input: NewEventInput): Promise<Result<CalendarState>>;
  };
  plan: {
    /** The latest auto-schedule: planned blocks, to-dos at risk, settings. */
    state(): Promise<PlanState>;
    /** Saves the settings and plans again; resolves once the new plan is ready. */
    setSettings(settings: PlanSettings): Promise<PlanState>;
    run(): Promise<PlanState>;
    /** Fires in every window after each new plan. */
    onChange(callback: (state: PlanState) => void): Unsubscribe;
  };
  content: {
    /** YouTube and Instagram numbers; `force` skips the 10-minute cache (refresh button). */
    state(force?: boolean): Promise<ContentState>;
    /** Checks the key and channel with YouTube, then saves them. A problem comes back as `youtube.error`. */
    connectYouTube(apiKey: string, channel: string): Promise<ContentState>;
    /** Checks the token with Instagram, then saves it. A problem comes back as `instagram.error`. */
    connectInstagram(token: string): Promise<ContentState>;
    /** Forgets the key or token; the daily history stays. */
    disconnect(platform: Platform): Promise<ContentState>;
  };
  focus: {
    view(): Promise<FocusView>;
    /** Starts a focus on a to-do (moved to In progress) or on nothing; `minutes` null = stopwatch. */
    start(todoId: string | null, minutes: number | null): Promise<FocusView>;
    act(action: FocusAction): Promise<FocusView>;
    /** Opens the join link of the meeting in heads-up. */
    join(): void;
    /** Hides the heads-up of the meeting in heads-up. */
    dismissMeeting(): void;
    setIsland(on: boolean): Promise<FocusView>;
    /** Fires in every window when the focus or the island setting changes (not every second). */
    onChange(callback: (view: FocusView) => void): Unsubscribe;
    /** Island window only: the pointer is over the island, so it takes clicks. */
    islandHover(over: boolean): void;
    /** Island window only: every change to what it shows. */
    onIsland(callback: (update: IslandUpdate) => void): Unsubscribe;
  };
  agents: AgentsApi;
  routines: RoutinesApi;
  chat: {
    start(options: ChatStartOptions): Promise<ChatStartResult>;
    send(id: number, message: ChatOutgoing): void;
    stop(id: number): void;
    onEvent(callback: (message: ChatEventMessage) => void): Unsubscribe;
    onExit(callback: (message: ChatExitMessage) => void): Unsubscribe;
    /** Saved conversations for the open folder, newest first. */
    list(): Promise<PastConversation[]>;
    /** A saved conversation's messages, as stream events, wherever it ran. */
    history(sessionId: string): Promise<unknown[]>;
    /** The latest chats in every folder (Dani, 2026-12-05: "list of recent chats"). */
    recent(): Promise<PastConversation[]>;
  };
}

/** Channel names, one place, `<area>:<action>`. */
export const IPC = {
  bootState: 'app:bootState',
  openFolderDialog: 'app:openFolderDialog',
  openFolder: 'app:openFolder',
  // The Finder view's pins (src/main/finderFolders.ts).
  pinnedFolders: 'app:pinnedFolders', setPinnedFolders: 'app:setPinnedFolders', pinFolderDialog: 'app:pinFolderDialog',
  removeRecent: 'app:removeRecent',
  saveLayout: 'app:saveLayout',
  setDirtyFiles: 'app:setDirtyFiles',
  setScheme: 'app:setScheme',
  menuCommand: 'app:menuCommand',
  listDir: 'fs:listDir',
  findFiles: 'fs:findFiles',
  locate: 'fs:locate',
  search: 'fs:search',
  startDrag: 'fs:startDrag',
  revealInFinder: 'fs:revealInFinder',
  readFile: 'fs:readFile',
  writeFile: 'fs:writeFile',
  saveImage: 'fs:saveImage',
  saveVideo: 'fs:saveVideo',
  createFile: 'fs:createFile',
  createDir: 'fs:createDir',
  rename: 'fs:rename',
  move: 'fs:move',
  modifiedTimes: 'fs:modifiedTimes',
  trash: 'fs:trash',
  confirmTrash: 'fs:confirmTrash',
  confirmDiscard: 'fs:confirmDiscard',
  watch: 'fs:watch',
  fsChange: 'fs:change',
  ptyStart: 'claude-terminal:start',
  ptyWrite: 'claude-terminal:write',
  ptyResize: 'claude-terminal:resize',
  ptyKill: 'claude-terminal:kill',
  ptyData: 'claude-terminal:data',
  ptyExit: 'claude-terminal:exit',
  agentsList: 'agents:list',
  agentsCreate: 'agents:create',
  agentsUpdate: 'agents:update',
  agentsRemove: 'agents:remove',
  agentsPickFolder: 'agents:pick-folder',
  agentsStatuses: 'agents:statuses',
  agentsChat: 'agents:chat',
  agentsSend: 'agents:send',
  agentsFreshChat: 'agents:fresh-chat',
  agentsMarkRead: 'agents:mark-read',
  agentsChanged: 'agents:changed',
  agentsStatusChanged: 'agents:status-changed',
  agentsChatUpdate: 'agents:chat-update',
  agentsOpen: 'agents:open',
  routinesList: 'routines:list',
  routinesSave: 'routines:save',
  routinesRemove: 'routines:remove',
  routinesRunNow: 'routines:run-now',
  routinesChanged: 'routines:changed',
  chatStart: 'claude-chat:start',
  chatSend: 'claude-chat:send',
  chatStop: 'claude-chat:stop',
  chatEvent: 'claude-chat:event',
  chatExit: 'claude-chat:exit',
  chatList: 'claude-chat:list',
  chatHistory: 'claude-chat:history', chatRecent: 'claude-chat:recent',
  inboxList: 'inbox:list',
  inboxAdd: 'inbox:add',
  inboxSetDone: 'inbox:setDone',
  inboxRemove: 'inbox:remove',
  inboxChanged: 'inbox:changed',
  ...PROJECT_CHANNELS,
  ...APPS_CHANNELS,
  ...QUICK_LOOK_CHANNELS, ...SHELL_RUN_CHANNELS,
  todosList: 'todos:list',
  todosAdd: 'todos:add',
  todosUpdate: 'todos:update',
  todosRemove: 'todos:remove',
  todosChanged: 'todos:changed',
  databasesList: 'databases:list',
  databasesSave: 'databases:save',
  databasesRemove: 'databases:remove',
  databasesChanged: 'databases:changed',
  pagesList: 'pages:list',
  pagesSave: 'pages:save',
  pagesRemove: 'pages:remove',
  pagesChanged: 'pages:changed',
  calendarState: 'calendar:state',
  calendarRange: 'calendar:range',
  calendarSetClient: 'calendar:setClient',
  calendarSignIn: 'calendar:signIn',
  calendarCancelSignIn: 'calendar:cancelSignIn',
  calendarSignOut: 'calendar:signOut',
  calendarSetVisible: 'calendar:setVisible',
  calendarCreateEvent: 'calendar:createEvent',
  planState: 'plan:state',
  planSetSettings: 'plan:setSettings',
  planRun: 'plan:run',
  planChanged: 'plan:changed',
  contentState: 'content:state',
  contentConnectYouTube: 'content:connectYouTube',
  contentConnectInstagram: 'content:connectInstagram',
  contentDisconnect: 'content:disconnect',
  focusView: 'focus:view',
  focusStart: 'focus:start',
  focusAct: 'focus:act',
  focusJoin: 'focus:join',
  focusDismissMeeting: 'focus:dismissMeeting',
  focusSetIsland: 'focus:setIsland',
  focusChanged: 'focus:changed',
  islandHover: 'island:hover',
  islandUpdate: 'island:update',
} as const;
