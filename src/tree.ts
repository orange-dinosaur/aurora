// The project's tree as a list the sidebar can draw. A nested list would mean
// a component that calls itself; one flat list of rows, each carrying how deep
// it sits, keeps the drawing in one place and the walking here, where it can
// be tested without a screen.

import type {
	FolderKind,
	FolderNode,
	Format,
	ProjectDocument,
	TreeNode,
} from "./types";
import type { Swatch } from "./bindings/Swatch";
import { MANUSCRIPT, isMatter, mayHold } from "./kinds";

/**
 * Enough about a folder to open it and to know what may be made inside it. A
 * tab holds one of these, since the overview it opens has no other way to
 * learn what it is looking at.
 */
export type FolderRef = {
	id: string;
	name: string;
	kind: FolderKind | null;
	/** The top-level folder it lives under, which decides the kind rules. */
	section: string;
	/**
	 * The folders above it from its section down, itself included. A document
	 * under it carries this as the start of its own trail, which is how
	 * anything working from the flat list of documents finds what is in here.
	 */
	trail: string[];
};

// Where a row sits, which is everything the sidebar needs that the node itself
// does not say.
type Place = {
	/** How many folders down from the section this row is. */
	depth: number;
	/**
	 * Its position among the nodes beside it. That is the index
	 * `reorder_document` takes.
	 */
	index: number;
	/** How many nodes share its level, so the menu knows where it can go. */
	siblings: number;
	/**
	 * The id of the folder holding it. A node only ever moves within its own,
	 * so a drag that leaves the group is refused rather than quietly meaning
	 * something the writer did not ask for.
	 */
	group: string;
	/**
	 * Whether the row is drawn faint: it is out of the book, or a folder above
	 * it is. Nothing else in the sidebar cares which of the two it was, and a
	 * scene under a switched-off chapter is out of the book whatever its own
	 * front matter says.
	 */
	dim: boolean;
};

export type Row =
	| (Place & {
			kind: "folder";
			id: string;
			name: string;
			folderKind: FolderKind | null;
			/** The words in every document below it, however deep. */
			words: number;
			/** Its pages in a screenplay's Manuscript, null anywhere else. */
			pages: number | null;
			/** The words or pages the writer means it to reach, null when unset. */
			target: number | null;
			/** How many nodes it holds directly, which is whether it opens. */
			holds: number;
			/** Whether what it holds is drawn under it. */
			expanded: boolean;
			/** As `FolderRef.trail`: from the section down, itself included. */
			trail: string[];
	  })
	| (Place & {
			kind: "document";
			document: ProjectDocument;
			/** The colour the writer chose for it, null when they have not. */
			colour: Swatch | null;
			/** The words in its body. */
			words: number;
			/** Its pages in a screenplay's Manuscript, null anywhere else. */
			pages: number | null;
	  });

/**
 * Whether the row sits in the Manuscript, where every row keeps its count in
 * view. Both kinds' trails start at their section.
 */
export function inManuscript(row: Row): boolean {
	const trail = row.kind === "folder" ? row.trail : row.document.trail;
	return trail[0] === MANUSCRIPT;
}

/**
 * Everything under one folder, depth first: a folder, then all it holds if it
 * is open, then whatever follows it. The section itself is not a row; the
 * sidebar draws its own header.
 *
 * `open` holds the ids of the folders the writer has expanded. Null stands for
 * all of them, which is what counting rows rather than drawing them wants.
 *
 * `above` is the folders these nodes already sit in, from the section down. The
 * sidebar walks a section's children and so passes its name; a caller with the
 * whole tree in hand starts from nothing.
 *
 * `out` says a folder above these nodes is out of the book, which takes
 * everything under it out with it.
 */
export function rows(
	nodes: TreeNode[],
	group: string,
	open: ReadonlySet<string> | null = null,
	depth = 0,
	above: string[] = [],
	out = false,
): Row[] {
	return nodes.flatMap((node, index) => {
		const place = {
			depth,
			index,
			siblings: nodes.length,
			group,
			dim: out || !node.inBook,
		};

		if (node.node === "document") {
			const document: ProjectDocument = {
				id: node.id,
				path: node.path,
				trail: node.trail,
				title: node.title,
				target: node.target,
			};
			const row: Row = {
				kind: "document",
				...place,
				document,
				colour: node.colour,
				words: node.words,
				pages: node.pages,
			};
			return [row];
		}

		const expanded = open === null || open.has(node.id);
		const trail = [...above, node.name];
		const row: Row = {
			kind: "folder",
			...place,
			id: node.id,
			name: node.name,
			folderKind: node.kind,
			words: node.words,
			pages: node.pages,
			target: node.target,
			holds: node.children.length,
			expanded,
			trail,
		};
		return expanded
			? [
					row,
					...rows(
						node.children,
						node.id,
						open,
						depth + 1,
						trail,
						place.dim,
					),
				]
			: [row];
	});
}

/**
 * The ids of the rows drawn inside the folder with this id: everything after it
 * until the list comes back up to its level. A drag is aimed at what is on
 * screen, so a folder drawn shut holds nothing here and keeps nothing back.
 */
export function inside(list: Row[], id: string): ReadonlySet<string> {
	const held = new Set<string>();
	const from = list.findIndex(
		(row) => row.kind === "folder" && row.id === id,
	);
	if (from === -1) {
		return held;
	}

	for (const row of list.slice(from + 1)) {
		if (row.depth <= list[from].depth) {
			break;
		}
		held.add(row.kind === "folder" ? row.id : row.document.id);
	}

	return held;
}

/** What a key does on a binder row: move to another row, or fold this one. */
export type TreeStep = { kind: "go"; to: number } | { kind: "toggle" } | null;

/**
 * A key pressed on the row at `at`, given every drawn row's depth and whether
 * this row is open: null for a row with nothing to open. Down and Up move,
 * Right opens or steps in, Left closes or climbs, Space folds. Enter is left
 * to the row's button, which opens it.
 */
export function treeStep(
	key: string,
	at: number,
	depths: number[],
	open: boolean | null,
): TreeStep {
	const go = (to: number): TreeStep =>
		to >= 0 && to < depths.length ? { kind: "go", to } : null;

	switch (key) {
		case "ArrowDown":
			return go(at + 1);
		case "ArrowUp":
			return go(at - 1);
		case "ArrowRight":
			if (open === null) {
				return null;
			}
			return open ? go(at + 1) : { kind: "toggle" };
		case "ArrowLeft": {
			if (open) {
				return { kind: "toggle" };
			}
			for (let i = at - 1; i >= 0; i--) {
				if (depths[i] < depths[at]) {
					return go(i);
				}
			}
			return null;
		}
		case " ":
			return open === null ? null : { kind: "toggle" };
		default:
			return null;
	}
}

/** The project's sections: the folders at the top of the tree. */
export function sections(nodes: TreeNode[]) {
	return nodes.filter((node) => node.node === "folder");
}

/**
 * The open set with every section folded, or with every section open when none
 * of them is. Folders deeper down keep whatever state they had, so unfolding a
 * section brings back the chapters that were open inside it.
 */
export function folded(
	open: ReadonlySet<string>,
	nodes: TreeNode[],
): ReadonlySet<string> {
	const next = new Set(open);
	const ids = sections(nodes).map((section) => section.id);
	const anyOpen = ids.some((id) => next.has(id));

	for (const id of ids) {
		if (anyOpen) {
			next.delete(id);
		} else {
			next.add(id);
		}
	}

	return next;
}

/**
 * Every word in the project. The tree already carries a count on each section,
 * so this asks no file anything.
 */
export function wordsIn(nodes: TreeNode[]): number {
	return sections(nodes).reduce((all, section) => all + section.words, 0);
}

/**
 * Each document's pages by id. Only a screenplay's Manuscript has any, so for
 * every other project this is empty.
 */
export function pagesBy(nodes: TreeNode[]): Map<string, number> {
	return new Map(
		rows(nodes, "").flatMap((row): [string, number][] =>
			row.kind === "document" && row.pages !== null
				? [[row.document.id, row.pages]]
				: [],
		),
	);
}

/** The folder with this id, and everything under it. */
export function folderOf(nodes: TreeNode[], id: string): FolderNode | null {
	for (const node of nodes) {
		if (node.node !== "folder") {
			continue;
		}
		if (node.id === id) {
			return node;
		}
		const found = folderOf(node.children, id);
		if (found !== null) {
			return found;
		}
	}
	return null;
}

/** `open` without the folders the tree no longer has, so a deleted folder's id
 * is not kept for good. */
export function pruned(
	open: ReadonlySet<string>,
	nodes: TreeNode[],
): ReadonlySet<string> {
	return new Set([...open].filter((id) => folderOf(nodes, id) !== null));
}

/** What a tab needs to open the folder with this id, as the sidebar builds it. */
export function folderRef(
	nodes: TreeNode[],
	id: string,
	above: string[] = [],
): FolderRef | null {
	for (const node of nodes) {
		if (node.node !== "folder") {
			continue;
		}
		const trail = [...above, node.name];
		if (node.id === id) {
			return {
				id: node.id,
				name: node.name,
				kind: node.kind,
				section: trail[0],
				trail,
			};
		}
		const found = folderRef(node.children, id, trail);
		if (found !== null) {
			return found;
		}
	}
	return null;
}

/** Every document in the tree, wherever it sits. */
export function documentsOf(nodes: TreeNode[]): ProjectDocument[] {
	return rows(nodes, "").flatMap((row) =>
		row.kind === "document" ? [row.document] : [],
	);
}

/** The ids of the folders a node sits in, outermost first. */
export function foldersAbove(nodes: TreeNode[], id: string): string[] {
	for (const node of nodes) {
		if (node.node !== "folder") {
			continue;
		}
		if (node.children.some((child) => child.id === id)) {
			return [node.id];
		}
		const deeper = foldersAbove(node.children, id);
		if (deeper.length > 0) {
			return [node.id, ...deeper];
		}
	}
	return [];
}

/**
 * The first document of the story itself: the first one a walk of the
 * Manuscript meets, passing over the front and back matter. Null when the
 * Manuscript holds none.
 */
export function firstScene(nodes: TreeNode[]): ProjectDocument | null {
	const manuscript = nodes.find(
		(node) => node.node === "folder" && node.name === MANUSCRIPT,
	);
	if (manuscript?.node !== "folder") {
		return null;
	}
	const story = manuscript.children.filter(
		(node) => node.node === "document" || !isMatter(node.kind),
	);
	return documentsOf(story)[0] ?? null;
}

/** What is on the move, as the list of destinations needs to know it. */
export type Moving = {
	id: string;
	/** A document has no kind and no rules; only a folder's kind is asked for. */
	kind: FolderKind | null;
	folder: boolean;
	/** The folder it sits in now, which is not somewhere to move it to. */
	from: string;
};

/** One folder the writer may aim at, as the menu draws it. */
export type Destination = {
	id: string;
	name: string;
	/** How far in to draw it, the sections being at nought. */
	depth: number;
	/** How many nodes it holds, which is the index that puts one at the end. */
	children: number;
	/** False when the rules turn it down, or when the node is already there. */
	allowed: boolean;
};

/**
 * Every folder in the project, depth first, said to be allowed or not.
 *
 * A node's own subtree is left out rather than drawn refused: it is not a place
 * that exists to be aimed at once the node is inside it. Everything else is
 * listed, so the writer can see the shape of the project while choosing, and
 * `mayHold` says which of them will take this node.
 */
export function destinations(
	nodes: TreeNode[],
	moving: Moving,
	format: Format = "novel",
): Destination[] {
	function walk(
		level: TreeNode[],
		depth: number,
		section: string,
	): Destination[] {
		return level.flatMap((node) => {
			if (node.node !== "folder" || node.id === moving.id) {
				return [];
			}

			// The section is the top-level folder, so at the top the folder is
			// its own section.
			const under = depth === 0 ? node.name : section;
			const destination: Destination = {
				id: node.id,
				name: node.name,
				depth,
				children: node.children.length,
				allowed:
					node.id !== moving.from &&
					(!moving.folder ||
						mayHold(
							format,
							under === MANUSCRIPT,
							node.kind,
							moving.kind,
						)),
			};

			return [destination, ...walk(node.children, depth + 1, under)];
		});
	}

	return walk(nodes, 0, "");
}
