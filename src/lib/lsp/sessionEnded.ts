/**
 * What an open window says when the server it was reading stops.
 *
 * Closing the *last* window on a project stops that project's language server, which is correct and
 * expected. A window that is still open and loses its server has to hear about it, or it silently
 * degrades: hover, definitions and diagnostics stop answering with no message anywhere. Only a
 * deliberate restart stays quiet, because the replacement is already on its way.
 *
 * One line of text, so it is a pure function; the shell owns where it is shown.
 */

/** The notice for a server that stopped while its window was still open. */
export function serverStoppedNotice(server: string): string {
	return `${server} stopped; reload the window to start it again`;
}
