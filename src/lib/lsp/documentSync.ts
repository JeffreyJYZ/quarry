import { useCallback, useEffect, useRef } from "react";
import { forgetDocumentVersion, setDocumentVersion } from "@/lib/lsp/documentVersions";
import { isMissingSessionError } from "@/lib/lsp/errors";
import { serverKindForPath, sessionId as makeSessionId } from "@/lib/lsp/served";
import type { LspStatusMap } from "@/lib/lsp/session";
import { lspChangeDocument, lspCloseDocument, lspOpenDocument } from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";

const CHANGE_DEBOUNCE_MS = 350;

export type DocumentSyncOptions = {
	root: string | null;
	path: string | null;
	text: string;
	report: (message: string) => void;
	/** Some server is answering; the per-file check below narrows it to this file's server. */
	ready: boolean;
	statuses: LspStatusMap;
};

/**
 * Keep the server that serves the active file in step with its text.
 *
 * A server only receives files it serves, so every effect here is gated on that kind being `ready`
 * — not merely on some server being up. Sending a document to a server that is starting, ended or
 * absent asks a process that is not there.
 */
export function useDocumentSync({
	root,
	path,
	text,
	report,
	ready,
	statuses,
}: DocumentSyncOptions): void {
	const latest = useRef({ text, report });
	latest.current = { text, report };
	const opened = useRef<{ root: string; path: string; text: string } | null>(null);
	// One value per running server, not the map's identity: the effects below open and close the
	// document, and a close publishes empty diagnostics for the file.
	const kind = serverKindForPath(path);
	const serverReady = kind !== null && statuses[kind].phase === "ready";
	// A tab whose buffer has not loaded yet reports empty text. Announcing that would tell the
	// server the file *is* empty, and clangd answers `documentSymbol` with `[]` for it — which
	// every surface draws as "this file has no symbols". So nothing is announced without text, and
	// the effect below announces it the moment the buffer arrives.
	const empty = text === "";

	/**
	 * The claim is written before the request settles: a symbol ask that arrives first would
	 * otherwise see "not open" and send a second `didOpen`, which resets the server mid-request.
	 */
	const claim = useCallback((next: { root: string; path: string; text: string } | null) => {
		opened.current = next;
	}, []);

	useEffect(() => {
		if (root === null || path === null || kind === null || !serverReady || !ready) {
			return;
		}
		const sessionId = makeSessionId(kind, root);
		const initial = latest.current.text;
		if (initial === "") return;
		let live = true;
		claim({ root, path, text: initial });
		lspOpenDocument(sessionId, path, initial).then(
			(version) => {
				if (!live) return;
				setDocumentVersion(path, version);
				const current = opened.current;
				if (current !== null && current.root === root && current.path === path) {
					current.text = initial;
				}
				const now = latest.current.text;
				if (now !== initial) {
					lspChangeDocument(sessionId, path, now).then(
						(next) => {
							if (live) setDocumentVersion(path, next);
						},
						(error) => {
							latest.current.report(`Sync document: ${describeError(error)}`);
						},
					);
				}
			},
			(error) => {
				if (!live) return;
				claim(null);
				latest.current.report(`Open document: ${describeError(error)}`);
			},
		);
		return () => {
			live = false;
			const open = opened.current;
			if (open !== null && open.root === root && open.path === path) {
				claim(null);
				forgetDocumentVersion(path);
				lspCloseDocument(sessionId, path).catch((error) => {
					if (isMissingSessionError(error)) return;
					latest.current.report(`Close document: ${describeError(error)}`);
				});
			}
		};
	}, [root, path, kind, serverReady, ready, claim]);

	useEffect(() => {
		if (root === null || path === null || kind === null || !serverReady) {
			return;
		}
		const sessionId = makeSessionId(kind, root);
		let live = true;
		const open = opened.current;
		const openedHere = open !== null && open.root === root && open.path === path;
		// Nothing announced yet, and no text to announce: the tab has not loaded. Sending "" would
		// blank a copy the server may already have read from disk.
		if (!openedHere && empty) {
			return;
		}
		// A file whose text arrived after its tab opened is announced here: the server has never
		// seen this document, and a `didChange` for one it does not hold is a protocol error.
		if (!openedHere) {
			claim({ root, path, text });
			lspOpenDocument(sessionId, path, text).then(
				(version) => {
					if (!live) return;
					setDocumentVersion(path, version);
				},
				(error) => {
					if (!live) return;
					claim(null);
					latest.current.report(`Open document: ${describeError(error)}`);
				},
			);
			return () => {
				live = false;
			};
		}
		if (open.text === text) {
			return;
		}
		const timer = setTimeout(() => {
			const open = opened.current;
			if (open !== null && open.root === root && open.path === path && open.text === text) {
				return;
			}
			lspChangeDocument(sessionId, path, text).then(
				(version) => {
					if (!live) return;
					setDocumentVersion(path, version);
					const current = opened.current;
					if (current !== null && current.root === root && current.path === path) {
						current.text = text;
					}
				},
				(error) => {
					latest.current.report(`Sync document: ${describeError(error)}`);
				},
			);
		}, CHANGE_DEBOUNCE_MS);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [root, path, text, kind, serverReady, empty, claim]);
}
