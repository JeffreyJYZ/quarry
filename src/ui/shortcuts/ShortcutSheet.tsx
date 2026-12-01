import type { ShortcutGroup } from "@/lib/consts/app";
import { useDialogFocus } from "@/ui/app/useDialogFocus";

export type { ShortcutEntry, ShortcutGroup } from "@/lib/consts/app";

export type ShortcutSheetProps = {
	groups: ShortcutGroup[];
	onClose: () => void;
};

export default function ShortcutSheet({ groups, onClose }: ShortcutSheetProps) {
	const { panelRef, onKeyDown } = useDialogFocus(true, { onClose });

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
				</div>
				<div className="shortcut-body">
					<p className="shortcut-copy">
						A native menu accelerator wins over an in-app binding with the same chord: a
						row marked menu opens the menu action, and a note names any in-app command
						that lost its chord.
					</p>
					{groups.map((group) => (
						<section className="shortcut-group" key={group.title}>
							<h2 className="shortcut-group-title">{group.title}</h2>
							<ul className="shortcut-list">
								{/* Two rows can name one action with different keys, so the keys are part of the id. */}
								{group.entries.map((entry) => (
									<li
										className="shortcut-row"
										key={`${entry.action}:${entry.keys.join("+")}`}
									>
										<span className="shortcut-keys">
											{entry.keys.map((key) => (
												<kbd
													className="shortcut-key"
													key={`${key}-${entry.keys.indexOf(key)}`}
												>
													{key}
												</kbd>
											))}
										</span>
										<span className="shortcut-action">
											{entry.action}
											{entry.menu === true ? (
												<span className="shortcut-menu">menu</span>
											) : null}
										</span>
										{entry.note === undefined ? null : (
											<span className="shortcut-note">{entry.note}</span>
										)}
									</li>
								))}
							</ul>
						</section>
					))}
				</div>
			</div>
		</div>
	);
}
