import { useRef, useState } from "react";
import { lspExecuteCommand } from "@/lib/project/api/lsp";
import type { CodeAction, FileEdit } from "@/lib/project/api";
import { sessionForContext } from "@/lib/lsp/context";

/** The code actions at the caret, and the one the user picks. */
export function useCodeActionMenu(options: {
	onApplyEdits: { current: ((edits: FileEdit[]) => void) | null };
	pathRef?: { current: string | null };
	onNotice?: { current: ((message: string) => void) | null };
}) {
	const [codeActions, setCodeActions] = useState<CodeAction[]>([]);
	const [codeMenuOpen, setCodeMenuOpen] = useState(false);
	/** The same flag, for the keymap built at mount: Escape has to see the menu opened later. */
	const codeMenuOpenRef = useRef(false);
	codeMenuOpenRef.current = codeMenuOpen;

	const apply = (action: CodeAction) => {
		setCodeMenuOpen(false);
		if (action.edits.length > 0) options.onApplyEdits.current?.(action.edits);
		if (action.command) {
			const session = sessionForContext(options.pathRef?.current ?? null);
			if (session !== null) {
				void lspExecuteCommand(session, action.command)
					.then(() => {
						options.onNotice?.current?.(action.title);
					})
					.catch(() => {
						options.onNotice?.current?.(`failed: ${action.title}`);
					});
			}
		} else if (action.edits.length === 0) {
			options.onNotice?.current?.(action.title);
		}
	};

	return {
		codeActions,
		setCodeActions,
		codeMenuOpen,
		codeMenuOpenRef,
		setCodeMenuOpen,
		apply,
	};
}
