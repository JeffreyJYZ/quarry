import { useEffect, useRef, useState } from "react";
import { symbolFailureNotice } from "@/lib/lsp/errors";
import type { StructureSource } from "@/lib/outline/structure";
import type { DocumentSymbol as LspSymbol } from "@/lib/project/api";
import { lspSymbols } from "@/lib/project/api";

/** How the popup reaches a file's symbols; a test replaces it with its own source. */
export type StructureLoad = (session: string, path: string) => Promise<LspSymbol[]>;

export const loadStructureSymbols: StructureLoad = (session, path) => lspSymbols(session, path);

export type StructureSymbols = {
	symbols: LspSymbol[];
	loading: boolean;
	error: string | null;
	/** The ask failed the way the UI retries it, so no answer exists yet — not an empty one. */
	unanswered: boolean;
};

const NONE: LspSymbol[] = [];

/**
 * The symbols of one file, dropped the moment the popup looks at another.
 *
 * A server answer carries no file of its own, so the sequence number is the only proof it belongs to
 * the file on screen; without it a slow reply for the previous tab overwrites the new list.
 */
export function useStructureSymbols(
	source: StructureSource,
	session: string | null,
	path: string | null,
	load: StructureLoad,
): StructureSymbols {
	const [symbols, setSymbols] = useState<LspSymbol[]>(NONE);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [unanswered, setUnanswered] = useState(false);
	const seqRef = useRef(0);

	useEffect(() => {
		const seq = ++seqRef.current;
		setSymbols(NONE);
		setError(null);
		setUnanswered(false);
		if (source !== "ready" || session === null || path === null) {
			setLoading(false);
			return;
		}
		setLoading(true);
		void load(session, path).then(
			(result) => {
				if (seqRef.current !== seq) return;
				setSymbols(result);
				setUnanswered(false);
				setLoading(false);
			},
			(failure: unknown) => {
				if (seqRef.current !== seq) return;
				// A failure the retry rules swallow leaves no notice but is not an answer either:
				// that third state is the one the popup used to draw as "no symbols".
				const notice = symbolFailureNotice(failure);
				setError(notice);
				setUnanswered(notice === null);
				setLoading(false);
			},
		);
	}, [source, session, path, load]);

	return { symbols, loading, error, unanswered };
}
