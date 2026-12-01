import { UNBOUND, UNBOUND_LABEL } from "@/lib/keybindings/model";

export type ShortcutRowProps = {
	action: string;
	/** The chord in force, or `UNBOUND`. */
	chord: string;
	/** True while this row waits for the next keystroke. */
	capturing: boolean;
	/** True when a native menu accelerator owns the row, so the menu badge is drawn. */
	menu: boolean;
	/** Why the row cannot be edited, or undefined when it can. */
	readOnlyReason?: string;
	note?: string;
	/** Why the last attempt was refused, if it was. */
	message?: string;
	onStart: () => void;
	onReset: () => void;
};

/** The chord as keys, or the capture prompt while this row is listening. */
function Keys(props: { chord: string; capturing: boolean }) {
	if (props.capturing) return <span className="shortcut-capturing">Press a chord…</span>;
	if (props.chord === UNBOUND) {
		return (
			<span className="shortcut-keys">
				<span className="shortcut-unbound">{UNBOUND_LABEL}</span>
			</span>
		);
	}
	return (
		<span className="shortcut-keys">
			{props.chord.split("+").map((key) => (
				<kbd className="shortcut-key" key={key}>
					{key}
				</kbd>
			))}
		</span>
	);
}

/**
 * One sheet row: the chord, the description, and its edit affordances.
 *
 * The grid is the sheet's own two columns — chords at a fixed width, everything else stacked in the
 * description column — so the editor adds no column and no width of its own. The chord is a button
 * when the row is editable, which makes click-to-capture reachable by keyboard too; a read-only row
 * keeps the same keys as a plain span and its reason rides in the description column.
 */
export default function ShortcutRow(props: ShortcutRowProps) {
	const { action, chord, capturing, menu, readOnlyReason, note, message } = props;
	const readOnly = readOnlyReason !== undefined;
	return (
		<li className={capturing ? "shortcut-row shortcut-row-capturing" : "shortcut-row"}>
			{readOnly ? (
				<Keys chord={chord} capturing={false} />
			) : (
				<button
					type="button"
					className="shortcut-rebind"
					aria-label={`Change the shortcut for ${action}`}
					aria-pressed={capturing}
					onClick={props.onStart}
				>
					<Keys chord={chord} capturing={capturing} />
				</button>
			)}
			<span className="shortcut-action">
				{action}
				{menu ? <span className="shortcut-menu">menu</span> : null}
				{readOnly ? (
					<span className="shortcut-fixed">{readOnlyReason}</span>
				) : (
					<button type="button" className="shortcut-reset" onClick={props.onReset}>
						Reset
					</button>
				)}
			</span>
			{note === undefined ? null : <span className="shortcut-note">{note}</span>}
			{message === undefined ? null : (
				<span className="shortcut-note shortcut-refusal" role="status">
					{message}
				</span>
			)}
		</li>
	);
}
