/** One accelerator row, and the groups that hold them. */

export type ShortcutEntry = {
	keys: string[];
	action: string;
	/** A native menu accelerator owns this chord, so the menu receives it before the window does. */
	menu?: boolean;
	/** Where a shadowed command can still be reached, or the surface a chord is confined to. */
	note?: string;
};

export type ShortcutGroup = {
	title: string;
	entries: ShortcutEntry[];
};
