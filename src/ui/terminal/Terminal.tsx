import { useEffect, useRef } from "react";
import { currentWindowLabel } from "@/lib/project/api";
import { tabStarts } from "@/lib/terminal/tabShape";
import { DEFAULT_FONT_SIZE } from "@/lib/terminal/fontSize";
import type { TerminalAppearance } from "@/ui/terminal/appearance";
import "@/ui/terminal/terminal.css";
import "@/ui/terminal/xterm.css";
import { shouldFocusTerminal } from "@/ui/terminal/focusTarget";
import TerminalHeader from "@/ui/terminal/TerminalHeader";
import TerminalScreen from "@/ui/terminal/TerminalScreen";
import { takeRestoredTabs } from "@/ui/terminal/restoredTabs";
import { publishSessions } from "@/ui/terminal/tabRegistry";
import { useTerminalTabKeys } from "@/ui/terminal/useTerminalKeys";
import { useTerminalRestart } from "@/ui/terminal/useTerminalRestart";
import { useTerminalSessions } from "@/ui/terminal/useTerminalSessions";
import { useXterm } from "@/ui/terminal/useXterm";

export type TerminalProps = {
	root: string;
	activePath?: string | null;
	/** Font size a new session starts at; the settings page owns the default. */
	defaultFontSize?: number;
	/** "right" docks the terminal as a column beside the editor instead of under it. */
	placement?: "bottom" | "right";
	/** Terminal font family; empty keeps the built-in monospace stack. */
	fontFamily?: string;
	/** Line height, letter spacing, cursor and scrollback; absent means the emulator defaults. */
	appearance?: TerminalAppearance;
};

/**
 * The terminal panel.
 *
 * Session state, the PTY listeners and the emulator live in their own modules; this file is the
 * shell that wires them together and draws the frame.
 */
export default function Terminal({
	root,
	activePath,
	defaultFontSize,
	placement = "bottom",
	fontFamily = "",
	appearance,
}: TerminalProps) {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const {
		sessions,
		activeId,
		setActiveId,
		activeIdRef,
		sessionsRef,
		updateSession,
		openSession,
		closeSession,
		send,
		subscribeRaw,
	} = useTerminalSessions({ root, activePath, defaultFontSize, containerRef });

	const active = sessions.find((s) => s.id === activeId) ?? null;

	// The emulator is per PTY, so a new tab or a restart gets a fresh screen rather than a leftover.
	const { write, focus } = useXterm({
		hostRef: containerRef,
		ptyId: active?.ptyId ?? null,
		fontSize: active?.fontSize ?? DEFAULT_FONT_SIZE,
		fontFamily,
		...(appearance ?? {}),
		onData: send,
	});

	// Open the tabs this window came back with — fresh shells in the directories the entry recorded,
	// which is the shape a restore can honestly give. A window with nothing parked opens one tab, so
	// the panel is never an empty box.
	// biome-ignore lint/correctness/useExhaustiveDependencies: mount only
	useEffect(() => {
		const restored = takeRestoredTabs(currentWindowLabel());
		const starts = tabStarts(restored);
		for (const start of starts) void openSession(start);
	}, []);

	// The panel owns its sessions, so it publishes their shape for the session snapshot to write.
	// biome-ignore lint/correctness/useExhaustiveDependencies: publishing is the change, not a value
	useEffect(() => {
		const index = sessions.findIndex((session) => session.id === activeId);
		publishSessions(currentWindowLabel(), sessions, index < 0 ? 0 : index);
	}, [sessions, activeId]);

	// Selecting a tab, and a fresh PTY inside it, both hand the keyboard to the shell.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the PTY id is the trigger, not a value
	useEffect(() => {
		if (activeId === null) return;
		focus();
	}, [activeId, active?.ptyId, focus]);

	const restart = useTerminalRestart({
		root,
		activePath,
		activeId,
		sessions,
		containerRef,
		updateSession,
	});

	useTerminalTabKeys(openSession, closeSession, activeIdRef);

	// Raw bytes for the active tab only: the buffer replays a session's pre-handshake output here too.
	useEffect(
		() =>
			subscribeRaw((ptyId, data) => {
				const current = sessionsRef.current.find((s) => s.id === activeIdRef.current);
				if (current?.ptyId !== ptyId) return;
				write(data);
			}),
		[subscribeRaw, sessionsRef, activeIdRef, write],
	);

	const selectTab = (id: number) => {
		setActiveId(id);
		focus();
	};
	const onPanelMouseDown = (event: React.MouseEvent<HTMLElement>) => {
		if (shouldFocusTerminal(event.target)) focus();
	};

	return (
		<section
			className={placement === "right" ? "terminal terminal-side" : "terminal"}
			aria-label="Terminal"
			onMouseDown={onPanelMouseDown}
		>
			<TerminalHeader
				sessions={sessions}
				active={active}
				activeId={activeId}
				onSelect={selectTab}
				onOpen={() => void openSession()}
				onClose={closeSession}
				onRestart={restart}
				updateSession={updateSession}
			/>
			{active === null ? (
				<div className="terminal-empty">
					<p>No terminal open.</p>
					<button
						type="button"
						className="terminal-restart"
						onClick={() => void openSession()}
					>
						New terminal
					</button>
				</div>
			) : (
				<TerminalScreen active={active} hostRef={containerRef} />
			)}
		</section>
	);
}
