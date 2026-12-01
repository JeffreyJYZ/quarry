import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";

export type OccurrenceItem = { from: number; to: number; strong: boolean };

export const setOccurrences = StateEffect.define<OccurrenceItem[] | null>();

/** Return the start offsets of every non-overlapping occurrence of `word` in `text`. */
export function occurrenceStarts(text: string, word: string): number[] {
	const result: number[] = [];
	if (word === "") return result;
	let index = 0;
	while (true) {
		const found = text.indexOf(word, index);
		if (found === -1) break;
		result.push(found);
		index = found + word.length;
	}
	return result;
}

/** A highlight the live document can hold: anything past its end belongs to a longer one. */
function inside(doc: { length: number }, item: OccurrenceItem): boolean {
	return item.from >= 0 && item.to > item.from && item.to <= doc.length;
}

export const occurrencesField = StateField.define<ReturnType<typeof Decoration.set>>({
	create() {
		return Decoration.none;
	},
	update(value, tr) {
		let next = value;
		let hadEffect = false;
		for (const effect of tr.effects) {
			if (effect.is(setOccurrences)) {
				hadEffect = true;
				const items = effect.value;
				if (items === null) {
					next = Decoration.none;
					continue;
				}
				// A published list was measured on the document the publisher could see, and that
				// can be the longer one an emptied buffer used to hold: `useOccurrenceHighlights`
				// answers after a round trip, so a highlight computed before Cmd+Backspace emptied
				// the file arrives against the empty document. Such a range is not a position in
				// this one, and CodeMirror keeps a decoration it is given — the view's next
				// decoration diff then maps the chunk start through a changeset the position does
				// not fit, and `mapPos` throws `Position N is out of range for changeset of length
				// M` out of `dispatch`. Dropping it here is not a swallowing catch: the answer was
				// for text that no longer exists, so there is nothing correct to draw.
				const ranges = items
					.filter((item) => inside(tr.state.doc, item))
					.map((item) => {
						const className = item.strong
							? "cm-occurrence cm-occurrence-strong"
							: "cm-occurrence";
						return Decoration.mark({ class: className }).range(item.from, item.to);
					});
				next = Decoration.set(ranges, true);
			}
		}
		if (tr.docChanged && !hadEffect) {
			next = Decoration.none;
		} else if (tr.docChanged && next !== Decoration.none) {
			next = next.map(tr.changes);
		}
		return next;
	},
	provide: (field) => EditorView.decorations.from(field),
});
