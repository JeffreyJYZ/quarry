import { lspErrorMessage } from "@/lib/lsp/paths";
import { describeError } from "@/lib/project/errors";

/** How a failed symbol read should be treated by every surface above the request. */
export type SymbolFailureClass = "retryable" | "silent" | "show";

// The document changed under the request: ask again against the new content, say nothing. The
// numeric code is checked first because clangd's message also contains the words "request cancelled".
const RETRYABLE = /-32801|content[\s_-]*modified|document[\s_-]*(?:was[\s_-]*)?modified/i;
// A request a newer one superseded, or a session that vanished: nobody needs a message.
const SILENT = /-32800|-32803|request[\s_-]*cancelled|server[\s_-]*cancelled/i;

/**
 * Whether a failure is just "that session is gone".
 *
 * A restart stops every server, and the document-sync cleanup then closes a document on the session it
 * has already torn down. That is expected; reporting it puts "no language server session" in the notice
 * line after every restart, which reads as a failure of the restart itself.
 */
export function isMissingSessionError(error: unknown): boolean {
	return describeError(error).toLowerCase().includes("no language server session");
}

/**
 * Classify a symbol failure once, so no caller invents its own wording or treats a request that must be
 * asked again as an error. `retryable` and `silent` both mean "show nothing"; only `retryable` means a
 * newer answer is expected, while `silent` means a newer request is already on its way (or the session
 * is being rebuilt).
 */
export function classifySymbolFailure(error: unknown): SymbolFailureClass {
	if (isMissingSessionError(error)) return "silent";
	const text = describeError(error);
	if (RETRYABLE.test(text)) return "retryable";
	if (SILENT.test(text)) return "silent";
	return "show";
}

/**
 * The line a failed symbol read should show, or null when the failure is not worth a message.
 *
 * A session can disappear between "a running server serves this file" and the request itself, and a
 * document can change under an in-flight request. Neither is a failure the user should read about: the
 * next running-set change asks again, so the panel and breadcrumb stay quiet rather than accusing a
 * server that is already coming back.
 */
export function symbolFailureNotice(error: unknown, prefix = ""): string | null {
	if (classifySymbolFailure(error) !== "show") return null;
	return `${prefix}${lspErrorMessage(describeError(error))}`;
}
