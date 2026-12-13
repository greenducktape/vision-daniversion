import { createElement } from 'react';
import { FolderKanban, FolderOpen } from 'lucide-react';
import type { SearchItem, SearchProvider } from '../../../renderer/core/feature';
import { displayTitle, showProject } from './projectsStore';

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** ⌘K over the posts (title, status, folder) and their folders. */
export const projectsSearch: SearchProvider = {
  id: 'projects',
  title: 'Posts',
  search: async (query) => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const projects = await window.vision.projects.list();
    const found = projects
      .filter((project) => {
        const haystack = fold(`${project.title} ${project.status} ${project.folder ?? ''}`);
        return words.every((word) => haystack.includes(word));
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
    return found.flatMap((project): SearchItem[] => {
      const post: SearchItem = {
        id: `project:${project.id}`,
        title: displayTitle(project.title),
        detail: project.status,
        kind: 'Post',
        icon: createElement(FolderKanban, { size: 15, strokeWidth: 1.5 }),
        run: () => showProject(project.id, project.title),
      };
      const folder = project.folder;
      if (!folder) return [post];
      return [
        post,
        {
          id: `folder:${project.id}`,
          title: folder.split('/').pop() ?? folder,
          detail: 'Ordner im Finder',
          kind: 'Folder',
          icon: createElement(FolderOpen, { size: 15, strokeWidth: 1.5 }),
          run: () => window.vision.fs.revealInFinder(folder),
        },
      ];
    });
  },
};
