import { useEffect, useState } from 'react';
import { ExternalLink, MessagesSquare, Paperclip, RefreshCw } from 'lucide-react';
import { TEAM, isAttachment, mention, readableText, threadTurn, type CommentsState, type CommentThread } from '../../../shared/comments';
import type { Project } from '../../../shared/projects';
import { openInWebView } from '../../../renderer/core/webNav';
import { timeAgo } from '../../../renderer/core/timeAgo';

const TURN_LABEL = { yours: 'Your turn', client: 'Waiting for the client', done: 'Done' } as const;

function Thread({ thread, onReply }: { thread: CommentThread; onReply: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const turn = threadTurn(thread);
  const insert = (part: string) => setText((current) => `${current}${current && !current.endsWith(' ') ? ' ' : ''}${part} `);
  const send = async () => {
    setSending(true);
    if (await onReply(text)) setText('');
    setSending(false);
  };
  return (
    <div className="proj-thread" data-turn={turn}>
      <span className="proj-thread-turn caption">{TURN_LABEL[turn]}</span>
      {thread.comments.map((comment) => (
        <div key={comment.uri || comment.createdAt} className="proj-comment">
          <div className="proj-comment-head">
            <span className="proj-comment-author">{comment.author}</span>
            <span className="caption">{timeAgo(comment.createdAt)}</span>
          </div>
          {isAttachment(comment.text) ? (
            <p className="proj-comment-file caption">
              <Paperclip size={12} strokeWidth={1.5} /> {comment.text.trim()} (open the row in Coda to see it)
            </p>
          ) : (
            <p className="proj-comment-text">{readableText(comment.text)}</p>
          )}
        </div>
      ))}
      <div className="proj-reply">
        <textarea className="proj-text" rows={2} value={text} placeholder="Reply…" onChange={(event) => setText(event.target.value)} />
        <div className="proj-reply-buttons">
          {TEAM.map((person) => (
            <button key={person.userId} className="proj-chip-button" onClick={() => insert(mention(person))} title={`Mention ${person.name} (notifies them)`}>
              @{person.name.split(' ')[0]}
            </button>
          ))}
          <button className="proj-chip-button" onClick={() => insert('korrigiert')}>korrigiert</button>
          <span className="flex-1" />
          <button className="proj-new" disabled={sending || !text.trim()} onClick={() => void send()}>{sending ? 'Sending…' : 'Send'}</button>
        </div>
        {text.includes('superhuman://users/') && <p className="caption">Shows as {readableText(text)}</p>}
      </div>
    </div>
  );
}

/** The client's comments on the post's Coda row, read and answered without opening Coda. */
export function ProjectComments({ project }: { project: Project }) {
  const rowId = project.codaRowId;
  const [state, setState] = useState<CommentsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!rowId) return;
    let live = true;
    void window.vision.comments.read(rowId).then((next) => live && setState(next));
    return () => {
      live = false;
    };
  }, [rowId]);

  if (!rowId) return <p className="caption">Not on the Coda board, so no comments. Sync Coda to link posts.</p>;

  const refresh = () => {
    setBusy(true);
    void window.vision.comments.read(rowId, true).then(setState).finally(() => setBusy(false));
  };
  const signIn = () => {
    setSigningIn(true);
    void window.vision.comments.signIn(rowId).then(setState).finally(() => setSigningIn(false));
  };
  const reply = async (threadUri: string, text: string) => {
    const next = await window.vision.comments.reply(rowId, threadUri, text);
    setState(next);
    return next.error === null;
  };

  return (
    <div className="proj-comments">
      <div className="proj-section-head">
        <MessagesSquare size={14} strokeWidth={1.5} />
        <span className="section-label">Comments</span>
        <span className="flex-1" />
        {state?.connected && (
          <button className="icon-button" title="Reload comments" aria-label="Reload comments" disabled={busy} onClick={refresh}>
            <RefreshCw size={13} strokeWidth={1.5} className={busy ? 'proj-spin' : undefined} />
          </button>
        )}
        <button className="icon-button" title="Open the row in Coda" aria-label="Open the row in Coda" onClick={() => project.codaLink && openInWebView('coda', project.codaLink)}>
          <ExternalLink size={13} strokeWidth={1.5} />
        </button>
      </div>
      {state?.error && <p className="proj-sync-error caption" role="alert">{state.error}</p>}
      {state && !state.connected && (
        <div className="proj-signin">
          <p className="caption">Sign in to Superhuman Docs once to see and answer the comments here. It opens in your browser, where Google sign-in works.</p>
          {signingIn ? (
            <button className="pill-button" onClick={() => void window.vision.comments.cancelSignIn()}>Waiting for the browser… Cancel</button>
          ) : (
            <button className="proj-new" onClick={signIn}>Sign in to see comments</button>
          )}
        </div>
      )}
      {!state && <div className="spinner" aria-label="Loading comments" />}
      {state?.connected && state.threads.length === 0 && !busy && <p className="caption">No comments yet.</p>}
      {state?.threads.map((thread) => <Thread key={thread.threadUri} thread={thread} onReply={(text) => reply(thread.threadUri, text)} />)}
    </div>
  );
}
