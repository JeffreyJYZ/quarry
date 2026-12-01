import type { ShortcutEntry, ShortcutGroup } from "@/lib/consts/app";
import { type KeybindingMap, normalizeChord } from "@/lib/keybindings/model";
import { effectiveChord } from "@/lib/keybindings/bindings";
import { isRebindable } from "@/lib/keybindings/rebindable";
import { commitBinding } from "@/lib/keybindings/commit";
import { useDialogFocus } from "@/ui/app/useDialogFocus";
import ShortcutRow from "@/ui/shortcuts/ShortcutRow";
import { useCapture, useCaptureState } from "@/ui/shortcuts/useCapture";

export type { ShortcutEntry, ShortcutGroup } from "@/lib/consts/app";

export type ShortcutSheetProps = {
	groups: ShortcutGroup[];
	/** The chords in force, defaults filled in by the caller. */
	bindings: KeybindingMap;
	/** Every change goes through the caller, which persists it. */
	onChange: (next: KeybindingMap) => void;
	onClose: () => void;
};

/**
 * The sheet: every command, its chord, and the affordances to change one.
 *
 * A row is editable only when something in the window reads its chord at keystroke time. A menu row
 * is an AppKit accelerator, so a rebind would need the native menu rebuilt in every window, and an
 * editor-keymap row is compiled into CodeMirror; either would save a chord nothing answers to, which
 * is the "looks saved, does nothing" bug this page exists to avoid. Both say why instead.
 */
export default function ShortcutSheet({ groups, bindings, onChange, onClose }: ShortcutSheetProps) {
	const { panelRef, onKeyDown } = useDialogFocus(true, { onClose });

	const commit = (action: string, chord: string) => {
		const outcome = commitBinding(bindings, action, chord);
		if ("refusal" in outcome) return outcome.refusal;
		onChange(outcome.next);
		return null;
	};

	const capture = useCaptureState(commit);
	useCapture({ active: capture.capturing !== null, onResult: capture.finish });

	return (
		// A div, not a button: a button brings the UA's centred text and its own font, which the
		// sheet then inherited, so every chord row was centred and set in a different typeface.
		// biome-ignore lint/a11y/noStaticElementInteractions: the backdrop dismisses on a press that lands on itself, like every other overlay here; the dialog inside carries the roles.
		<div
			className="shortcut-backdrop"
			role="presentation"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div
				className="shortcut-sheet"
				role="dialog"
				aria-modal="true"
				aria-label="Keyboard shortcuts"
				tabIndex={-1}
				ref={panelRef}
				onKeyDown={onKeyDown}
			>
				<div className="shortcut-head">
					<span className="label">shortcuts</span>
					<button type="button" className="shortcut-restore" onClick={() => onChange({})}>
						Restore all defaults
					</button>
				</div>
				<div className="shortcut-body">
					<p className="shortcut-copy">
						Click a chord to change it. Escape cancels; Backspace clears it to Unbound.
						A chord another command already uses is refused by name. A row marked menu
						belongs to the native menu bar, and a row the editor's own keymap answers
						keeps a fixed key, so both stay read-only. Cmd+` , Cmd+Tab, Cmd+Space, Cmd+Q
						and Cmd+W belong to macOS and are never offered.
					</p>
					{groups.map((group) => (
						<section className="shortcut-group" key={group.title}>
							<h2 className="shortcut-group-title">{group.title}</h2>
							<ul className="shortcut-list">
								{/* Two rows can name one action with different keys, so the keys are part of the id. */}
								{group.entries.map((entry) => {
									const refusal =
										capture.message?.action === entry.action
											? capture.message.text
											: undefined;
									return (
										<ShortcutRow
											key={`${entry.action}:${entry.keys.join("+")}`}
											action={entry.action}
											chord={
												entry.menu === true
													? /* A menu row is an AppKit accelerator: its chord is
													     what the menu owns, never a stored value. */
														(normalizeChord(entry.keys) ?? "")
													: effectiveChord(
															bindings,
															entry.action,
															entry.keys,
														)
											}
											capturing={capture.capturing === entry.action}
											readOnlyReason={readOnlyReason(entry)}
											menu={entry.menu === true}
											note={entry.note}
											message={refusal}
											onStart={() => capture.start(entry.action)}
											onReset={() => {
												capture.clearMessage();
												onChange(withDefault(bindings, entry));
											}}
										/>
									);
								})}
							</ul>
						</section>
					))}
				</div>
			</div>
		</div>
	);
}

/** One row back to the chord the sheet documents for it. */
function withDefault(bindings: KeybindingMap, entry: { action: string; keys: string[] }) {
	const next = { ...bindings };
	const documented = normalizeChord(entry.keys);
	if (documented === null) delete next[entry.action];
	else next[entry.action] = documented;
	return next;
}

/**
 * Why a row cannot be edited here, or undefined when it can.
 *
 * Two separate mechanisms make a row read-only and both say so plainly: a native menu accelerator,
 * which AppKit answers before the window sees the key, and a chord nothing in the window reads, which
 * the sheet must not pretend to save.
 */
function readOnlyReason(entry: ShortcutEntry): string | undefined {
	if (entry.menu === true) return "Owned by the menu bar, so it is changed there.";
	if (!isRebindable(entry.action)) return "Fixed key; the editor's keymap owns it.";
	return undefined;
}
