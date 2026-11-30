import type { Swatch } from "./bindings/Swatch";
import type { TreeNode } from "./types";

/** Each swatch's name as the writer reads it, in the order the picker lays them out. */
const LABELS: Record<Swatch, string> = {
	peach: "Peach",
	pink: "Pink",
	teal: "Teal",
	blue: "Blue",
	yellow: "Yellow",
	red: "Red",
	lime: "Lime",
	green: "Green",
	sky: "Sky",
	lavender: "Lavender",
	violet: "Violet",
	sand: "Sand",
	olive: "Olive",
	slate: "Slate",
	mauve: "Mauve",
};

export const SWATCHES = Object.keys(LABELS) as Swatch[];

export function swatchLabel(swatch: Swatch): string {
	return LABELS[swatch];
}

/** The CSS colour of a swatch, which follows the theme. */
export function swatchVar(swatch: Swatch): string {
	return `var(--swatch-${swatch})`;
}

/**
 * The swatch a character or location shows before the writer picks one. Read
 * from its id alone, so hiding or reordering rows never changes it.
 */
export function automatic(id: string): Swatch {
	let hash = 0;
	for (const char of id) {
		hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	}
	return SWATCHES[hash % SWATCHES.length];
}

/** The colour the writer chose for each document in the tree that has one. */
export function coloursOf(
	nodes: TreeNode[],
	into = new Map<string, Swatch>(),
): Map<string, Swatch> {
	for (const node of nodes) {
		if (node.node === "folder") {
			coloursOf(node.children, into);
		} else if (node.colour !== null) {
			into.set(node.id, node.colour);
		}
	}
	return into;
}
