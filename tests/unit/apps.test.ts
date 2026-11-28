import { describe, expect, it } from 'vitest';
import { isGithubUser, isRepoName, parseStatus, repoFromRemote, sortRepos, type AppRepo } from '../../src/shared/apps';

describe('apps', () => {
  it('reads GitHub remotes', () => {
    expect(repoFromRemote('https://github.com/greenducktape/FoodTrain.git')).toBe('greenducktape/foodtrain');
    expect(repoFromRemote('git@github.com:greenducktape/OnyxBible.git\n')).toBe('greenducktape/onyxbible');
    expect(repoFromRemote('https://github.com/greenducktape/OnyxBible')).toBe('greenducktape/onyxbible');
    expect(repoFromRemote('https://gitlab.com/x/y.git')).toBeNull();
  });

  it('reads branch and changes', () => {
    expect(parseStatus('## main...origin/main [ahead 1]\n M a.ts\n?? b.ts\n')).toEqual({ branch: 'main', changes: 2 });
    expect(parseStatus('## No commits yet on main\n')).toEqual({ branch: 'main', changes: 0 });
    expect(parseStatus('## HEAD (no branch)\n')).toEqual({ branch: null, changes: 0 });
  });

  it('checks names before they reach git or a URL', () => {
    expect(isRepoName('Fernw-rme-Pr-se')).toBe(true);
    expect(isRepoName('../etc')).toBe(false);
    expect(isRepoName('..')).toBe(false);
    expect(isGithubUser('greenducktape')).toBe(true);
    expect(isGithubUser('a/b')).toBe(false);
  });

  it('puts apps on this Mac first, then the most recently worked on', () => {
    const repo = (name: string, pushedAt: number, local = false): AppRepo => ({
      name, description: '', url: '', language: null, pushedAt,
      local: local ? { path: `/x/${name}`, branch: 'main', changes: 0, lastCommit: null } : null,
    });
    expect(sortRepos([repo('a', 5), repo('b', 1, true), repo('c', 9)]).map((item) => item.name)).toEqual(['b', 'c', 'a']);
  });
});
