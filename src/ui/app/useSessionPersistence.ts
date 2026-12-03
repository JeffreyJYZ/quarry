import { useEffect, useRef, useState } from "react";
import {
	currentWindowLabel,
	readWindowSession,
	revealWindow,
	writeWindowSession,
} from "@/lib/project/api";
import type { SessionSnapshot } from "@/ui/app/sessionSettings";
import { finishRestore } from "@/ui/app/finishRestore";
import { readUserWide, writeUserWide } from "@/ui/app/sessionUserWide";
import { restoreThisWindow, type SessionSetters } from "@/ui/app/restoreThisWindow";
import { snapshotSignature } from "@/ui/app/sessionSignature";
import { currentGeometry } from "@/ui/app/windowGeometry";
import { windowSessionFrom } from "@/ui/app/windowSession";

export type { SessionSnapshot };

/** A pause this long ends the burst of keystrokes that one write has to cover. */
const SESSION_WRITE_DEBOUNCE_MS = 400;

export type { SessionSetters };

/**
 * Restores this window's session on launch and writes it back.
 *
 * The file holds two things: user-wide fields, which any window may save, and one entry per window
 * for the project, tabs, panels and geometry each window owns. The backend keeps every window entry
 * a save did not own, so a second window saving cannot delete the first one's entry — which is what
 * made only one window come back before this existed.
 */
export function useSessionPersistence(options: {
	snapshotRef: React.RefObject<SessionSnapshot>;
	setters: SessionSetters;
}): {
	restoredRef: React.RefObject<boolean>;
	restoring: boolean;
	preserved: React.RefObject<Record<string, unknown>>;
} {
	const { snapshotRef, setters } = options;
	const [restoring, setRestoring] = useState(true);
	const restoredRef = useRef(false);
	const preserved = useRef<Record<string, unknown>>({});
	const label = useRef(currentWindowLabel());
	/** The root a restore failed on, so its record is kept rather than erased by the next save. */
	const failedRoot = useRef<string | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the setters are stable dispatch functions
	useEffect(() => {
		let cancelled = false;
		const isCancelled = () => cancelled;
		void finishRestore({
			run: async () => {
				preserved.current = await readUserWide(setters);
				if (cancelled) return;
				const session = await readWindowSession(label.current);
				if (cancelled) return;
				failedRoot.current = await restoreThisWindow(session, setters, isCancelled);
			},
			// The window was built hidden: showing it is what puts a restored shell on screen, and a
			// restore that threw still gets one rather than a process with nothing visible.
			reveal: () => revealWindow(label.current),
			onFailure: (message) => {
				if (!cancelled) setters.onNotice(message);
			},
		}).then(() => {
			restoredRef.current = true;
			// The shell mounts already holding the restored state, so the first frame is not empty.
			if (!cancelled) setRestoring(false);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	const write = () => {
		if (!restoredRef.current) return;
		const snapshot = snapshotRef.current;
		if (snapshot === null) return;
		// A project that would not open is not an empty project: rewriting its root as null would
		// delete the record the user needs when the folder comes back.
		const root = rootForWrite(snapshot, failedRoot.current);
		void (async () => {
			const geometry = await currentGeometry();
			// The user-wide save and this window's entry are independent, so one failing must not
			// stop the other from landing.
			await Promise.allSettled([
				writeWindowSession(windowSessionFrom(snapshot, label.current, root, geometry)),
				writeUserWide(preserved.current, snapshot),
			]);
		})();
	};

	// Debounced because typing moves the caret and the buffer on every keystroke.
	// A counter that only moves when the serialized snapshot changes keeps the timer from being
	// cleared on every unrelated render.
	const serialized = snapshotSignature(snapshotRef.current);
	const changeCounter = useRef(0);
	const previousSerialized = useRef<string | null>(null);
	if (serialized !== previousSerialized.current) {
		previousSerialized.current = serialized;
		changeCounter.current += 1;
	}
	// biome-ignore lint/correctness/useExhaustiveDependencies: changeCounter is a ref-derived change token
	useEffect(() => {
		const timer = window.setTimeout(write, SESSION_WRITE_DEBOUNCE_MS);
		return () => window.clearTimeout(timer);
	}, [changeCounter.current]);

	// A hidden window means a quit is likely; write before the webview goes away.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the write reads a ref, not a value
	useEffect(() => {
		const handleVisibility = () => {
			if (document.visibilityState === "hidden") write();
		};
		document.addEventListener("visibilitychange", handleVisibility);
		return () => document.removeEventListener("visibilitychange", handleVisibility);
	}, []);

	return { restoredRef, restoring, preserved };
}

/**
 * The root a write should record when the project itself never opened.
 *
 * `null` for a window that genuinely had no project, and the failed root otherwise, so the entry
 * keeps it until the folder comes back rather than being erased by the ordinary save.
 */
function rootForWrite(snapshot: SessionSnapshot, failedRoot: string | null): string | null {
	return snapshot.project?.root ?? failedRoot;
}
