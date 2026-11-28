/** IPC channel names of Projects and its Coda comments (kept apart so ipc.ts stays short); spread into `IPC`. */
export const PROJECT_CHANNELS = {
  projectsList: 'projects:list',
  projectsAdd: 'projects:add',
  projectsUpdate: 'projects:update',
  projectsRemove: 'projects:remove',
  projectsChanged: 'projects:changed',
  projectsSyncState: 'projects:syncState',
  projectsSync: 'projects:sync',
  projectsSetToken: 'projects:setToken',
  projectsDriveFolders: 'projects:driveFolders',
  projectsThumbnail: 'projects:thumbnail',
  projectsAddChat: 'projects:addChat',
  commentsRead: 'comments:read',
  commentsSignIn: 'comments:signIn',
  commentsCancelSignIn: 'comments:cancelSignIn',
  commentsSignOut: 'comments:signOut',
  commentsReply: 'comments:reply',
} as const;
