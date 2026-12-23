import type { Document } from '@hocuspocus/server';
import type { TextEdit } from 'promptbook-format';
import type * as Y from 'yjs';
import type { Sync } from './sync.js';

// The server's write path into a project's document (connector design
// decision 4): through Hocuspocus's direct connection, so open editors get
// the change at once, offline clients merge it on reconnect, and the store
// and its summary stay the single one in sync.ts.
//
// A direct connection skips onAuthenticate: callers check first that the
// project is the user's and not in the bin.

export interface LiveDocument {
  // The document as the open clients have it. Read it, never write it here:
  // writes go through transact.
  readonly doc: Y.Doc;
  // Runs fn as one local transaction that every connected client receives,
  // and answers what fn returns. An error thrown by fn rejects it. Yjs does
  // not roll back: fn checks everything before it changes anything.
  transact<T>(fn: (doc: Y.Doc) => T): Promise<T>;
  // A stateless message to every client of the document.
  broadcast(message: string): void;
  // Ends the connection and stores the document at once; the summary row and
  // the stored message follow from onStoreDocument.
  close(): Promise<void>;
}

// Opens the project's document, loading it from the database when no one has
// it open. Keep it open across a read, an await and a write: the document
// then stays the same object in memory, and every check repeated inside
// transact sees what the clients see.
export async function openLiveDocument(sync: Sync, projectId: string, userId: string): Promise<LiveDocument> {
  const connection = await sync.hocuspocus.openDirectConnection(projectId, { userId, sessionHash: null, grantId: null });
  const document = connection.document as Document;
  let closed = false;
  return {
    doc: document,
    async transact<T>(fn: (doc: Y.Doc) => T): Promise<T> {
      if (closed) throw new Error('The live document is closed.');
      let result!: T;
      // The function runs synchronously inside Y.Doc.transact; awaiting the
      // call carries an error thrown in it to the caller.
      await connection.transact((doc) => {
        result = fn(doc);
      });
      return result;
    },
    broadcast(message) {
      if (!closed) document.broadcastStateless(message);
    },
    async close() {
      if (closed) return;
      closed = true;
      await connection.disconnect();
    },
  };
}

// Runs fn as one transaction on the project's live document, then stores it.
// An error inside fn reaches the caller; the connection is closed either way.
export async function withLiveDocument<T>(
  sync: Sync,
  projectId: string,
  userId: string,
  fn: (doc: Y.Doc) => T,
): Promise<T> {
  const live = await openLiveDocument(sync, projectId, userId);
  try {
    return await live.transact(fn);
  } finally {
    await live.close();
  }
}

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

// Makes the edits in the prep document, each one made as small as it can be:
// the start and the end it shares with the text it replaces stay, and one
// delete and one insert change what is between, so cursors and concurrent
// typing elsewhere survive, the text between two edits included. Never splits
// a surrogate pair. The edits are in text order, on the text as it is, and do
// not overlap. Call it inside a transaction.
export function editDocumentText(doc: Y.Doc, edits: readonly TextEdit[]): void {
  const text = doc.getText('document');
  const whole = text.toString();
  // From the last, so each edit's positions still hold.
  for (const { from, to, insert: next } of [...edits].reverse()) {
    const old = whole.slice(from, to);
    if (old === next) continue;
    const max = Math.min(old.length, next.length);
    let start = 0;
    while (start < max && old.charCodeAt(start) === next.charCodeAt(start)) start++;
    if (start > 0 && isHighSurrogate(old.charCodeAt(start - 1))) start--;
    let end = 0;
    while (end < max - start && old.charCodeAt(old.length - 1 - end) === next.charCodeAt(next.length - 1 - end)) end++;
    if (end > 0 && isLowSurrogate(old.charCodeAt(old.length - end))) end--;
    const removed = old.length - start - end;
    if (removed > 0) text.delete(from + start, removed);
    const inserted = next.slice(start, next.length - end);
    if (inserted) text.insert(from + start, inserted);
  }
}

// Makes the prep document read `next` with one such edit.
export function setDocumentText(doc: Y.Doc, next: string): void {
  editDocumentText(doc, [{ from: 0, to: doc.getText('document').length, insert: next }]);
}

// The text the edits give, as editDocumentText leaves it.
export function editedText(text: string, edits: readonly TextEdit[]): string {
  let out = '';
  let at = 0;
  for (const { from, to, insert } of edits) {
    out += text.slice(at, from) + insert;
    at = to;
  }
  return out + text.slice(at);
}

// Tells a project's open clients that a snapshot was made, when any has it
// open.
export function snapshotMessage(snapshot: { id: string; kind: string }): string {
  return JSON.stringify({ type: 'snapshot', id: snapshot.id, kind: snapshot.kind });
}

export function broadcastToProject(sync: Sync, projectId: string, message: string): void {
  sync.hocuspocus.documents.get(projectId)?.broadcastStateless(message);
}
