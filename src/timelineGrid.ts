// Which rows the timeline draws and which scenes sit in each. A row is a
// character or a place, and a scene sits in every row whose subject it names
// or tags, so one scene can show more than once down the same column.

import type { Marker } from "./bindings/Marker";
import type { Place } from "./bindings/Place";
import type { SceneLevel } from "./bindings/SceneLevel";
import { isMatter } from "./kinds";
import type { TreeNode } from "./types";
import { appearancesIn, type Mentionable, type Subject } from "./lib/mentions";

/**
 * Where a dragged scene would go: the gap it lands in, counted from the gap
 * before the first scene, the place `place_scene` stores, and the scene on its
 * right, if any. `release` is the spot it leaves, which the scenes placed
 * after it take so that they stay where they are. `next` is the first scene
 * after it and those scenes, which must stay behind them.
 */
export type Drop = {
	gap: number;
	place: Place;
	before: string | null;
	release: Place;
	next: string | null;
};

/** Where each dragged scene was put, as the timeline reports it. */
export type Placed = { [id in string]?: Place };

/**
 * The gap nearest `x` pixels right of the first scene's left edge, with
 * columns `pitch` apart: 0 before the first scene, `count` after the last.
 */
export function gapAt(x: number, pitch: number, count: number): number {
	return Math.min(count, Math.max(0, Math.round(x / pitch)));
}

/** A marker and the columns it names, `from` its scene up to `to`. */
export type Stretch = { marker: Marker; from: number; to: number };

/**
 * Each marker whose scene is in `order`, left to right, running up to the
 * next marker or the last scene.
 */
export function stretchesOf(markers: Marker[], order: string[]): Stretch[] {
	const at = new Map(order.map((id, index) => [id, index]));
	const starts = markers
		.flatMap((marker) => {
			const from = at.get(marker.before);
			return from === undefined ? [] : [{ marker, from }];
		})
		.sort((one, other) => one.from - other.from);
	return starts.map((start) => ({
		...start,
		to: starts.find((next) => next.from > start.from)?.from ?? order.length,
	}));
}

/**
 * The scene a marker put in `gap` would sit before, or null past the last
 * scene or where a marker already starts, the dragged one's own gap included.
 */
export function markerAt(
	gap: number,
	order: string[],
	stretches: Stretch[],
): string | null {
	return gap >= order.length ||
		stretches.some((stretch) => stretch.from === gap)
		? null
		: order[gap];
}

/**
 * Where `moving` lands when let go `x` pixels right of the first scene's left
 * edge, with columns `pitch` apart. The nearest gap wins. Null for either gap
 * beside the scene, which would leave it where it is.
 */
export function dropAt(
	x: number,
	pitch: number,
	order: string[],
	placed: Placed,
	moving: string,
): Drop | null {
	return dropIn(gapAt(x, pitch, order.length), order, placed, moving);
}

/**
 * Where `moving` lands one step earlier (-1) or later (1) without a drag,
 * past the scene beside it. Null at either end.
 */
export function stepped(
	order: string[],
	placed: Placed,
	moving: string,
	step: -1 | 1,
): Drop | null {
	const at = order.indexOf(moving);
	const gap = step < 0 ? at - 1 : at + 2;
	return at === -1 || gap < 0 || gap > order.length
		? null
		: dropIn(gap, order, placed, moving);
}

/**
 * The scene a marker would start before one scene earlier (-1) or later (1),
 * or null where that is past an end or another marker starts.
 */
export function markerStepped(
	stretch: Stretch,
	step: -1 | 1,
	order: string[],
	stretches: Stretch[],
): string | null {
	const gap = stretch.from + step;
	return gap < 0 ? null : markerAt(gap, order, stretches);
}

/** Which of the five block colours the marker at `index` takes, 1 to 5. */
export function hue(index: number): number {
	return (index % 5) + 1;
}

function dropIn(
	gap: number,
	order: string[],
	placed: Placed,
	moving: string,
): Drop | null {
	const at = order.indexOf(moving);
	if (gap === at || gap === at + 1) {
		return null;
	}
	const left = gap === 0 ? null : order[gap - 1];
	return {
		gap,
		place: left === null ? "first" : { after: left },
		before: order[gap] ?? null,
		release: at <= 0 ? "first" : { after: order[at - 1] },
		next:
			order
				.slice(at + 1)
				.find((id) => !follows(id, moving, placed, order.length)) ??
			null,
	};
}

/**
 * Whether `id` was placed after `anchor`, directly or down a chain. The bound
 * stops a loop of anchors.
 */
function follows(
	id: string,
	anchor: string,
	placed: Placed,
	bound: number,
): boolean {
	let at = id;
	for (let step = 0; step < bound; step += 1) {
		const place = placed[at];
		if (place === undefined || place === "first") {
			return false;
		}
		if (place.after === anchor) {
			return true;
		}
		at = place.after;
	}
	return false;
}

/** One row: a subject, or `null` for the scenes that name none. */
export type TimelineRow = {
	subject: Subject | null;
	/** The ids of the scenes that sit in this row. */
	scenes: Set<string>;
};

/**
 * The rows for `section`'s subjects ("Characters" or "Locations"), each in the
 * order its subject is first met in story order, then one row for the scenes
 * that name none of them. A subject no scene names has no row, and the last
 * row is left out when every scene names someone.
 *
 * A `hidden` subject has no row either, but a scene that names only hidden
 * subjects still names someone, so it is not moved to the last row.
 */
export function rowsOf(
	order: string[],
	documents: Mentionable[],
	section: string,
	screenplay: boolean,
	hidden: ReadonlySet<string> = new Set(),
): TimelineRow[] {
	const subjects = subjectsOf(documents, section);
	const byId = new Map(documents.map((document) => [document.id, document]));
	const rows = new Map<string, TimelineRow>();
	const nobody = new Set<string>();

	for (const scene of order) {
		const document = byId.get(scene);
		const named =
			document === undefined
				? []
				: appearancesIn(document, subjects, screenplay);
		if (named.length === 0) {
			nobody.add(scene);
		}
		for (const { subject } of named) {
			const row = rows.get(subject.id) ?? { subject, scenes: new Set() };
			row.scenes.add(scene);
			rows.set(subject.id, row);
		}
	}

	const all = [...rows.values()].filter(
		(row) => row.subject === null || !hidden.has(row.subject.id),
	);
	if (nobody.size > 0) {
		all.push({ subject: null, scenes: nobody });
	}
	return all;
}

/** The pages filed under `section`, by title, which is what the row list offers. */
export function subjectsOf(
	documents: Mentionable[],
	section: string,
): Subject[] {
	return documents
		.filter((document) => document.trail[0] === section)
		.map(({ id, title, names }) => ({ id, title, names }))
		.sort((one, other) => one.title.localeCompare(other.title));
}

/** What the folder `id` holds, wherever it sits in the tree. */
export function childrenOf(nodes: TreeNode[], id: string): TreeNode[] {
	for (const node of nodes) {
		if (node.node === "folder") {
			if (node.id === id) {
				return node.children;
			}
			const found = childrenOf(node.children, id);
			if (found.length > 0) {
				return found;
			}
		}
	}
	return [];
}

/**
 * A row of the chapters view. A heading is a part, which holds no scenes of
 * its own, with its chapters one step in below it. A null id is the row of a
 * screenplay's scenes in no act.
 */
export type ChapterRow = {
	id: string | null;
	label: string;
	scenes: Set<string>;
	depth: 0 | 1;
	heading: boolean;
};

/**
 * The rows for the chapters under the timeline's folder, in binder order, each
 * holding the scenes below it that `order` draws. A row with none is left out,
 * and so is a `hidden` one. A hidden part takes its chapters with it, and a
 * part with no chapter left has no heading.
 *
 * A document sitting straight in a part or in the folder is a chapter of its
 * own. A screenplay's acts are flat rows, and whatever sits outside every act
 * goes in one last row with a null id. Front and back matter are not the
 * story, so they have no row.
 */
export function chaptersOf(
	nodes: TreeNode[],
	order: readonly string[],
	screenplay: boolean,
	hidden: ReadonlySet<string> = new Set(),
): ChapterRow[] {
	const drawn = new Set(order);
	const rows: ChapterRow[] = [];
	const loose = new Set<string>();

	function scenesIn(node: TreeNode, into = new Set<string>()): Set<string> {
		if (node.node === "folder") {
			node.children.forEach((child) => scenesIn(child, into));
		} else if (drawn.has(node.id)) {
			into.add(node.id);
		}
		return into;
	}

	function chapter(node: TreeNode, depth: 0 | 1): ChapterRow[] {
		const scenes = scenesIn(node);
		return scenes.size === 0 || hidden.has(node.id)
			? []
			: [
					{
						id: node.id,
						label: node.node === "folder" ? node.name : node.title,
						scenes,
						depth,
						heading: false,
					},
				];
	}

	for (const node of nodes) {
		if (node.node === "folder" && isMatter(node.kind)) {
			continue;
		}
		if (node.node !== "folder" || node.kind !== "part") {
			if (screenplay) {
				scenesIn(node, loose);
			} else {
				rows.push(...chapter(node, 0));
			}
		} else if (screenplay) {
			rows.push(...chapter(node, 0));
		} else if (!hidden.has(node.id)) {
			const under = node.children.flatMap((child) => chapter(child, 1));
			if (under.length > 0) {
				rows.push(
					{
						id: node.id,
						label: node.name,
						scenes: new Set(),
						depth: 0,
						heading: true,
					},
					...under,
				);
			}
		}
	}

	if (loose.size > 0) {
		rows.push({
			id: null,
			label: "",
			scenes: loose,
			depth: 0,
			heading: false,
		});
	}
	return rows;
}

/**
 * The chapter rows folded to a scene level. By part, each part's heading and
 * chapters become one row; a chapter outside any part stays as it is. One row
 * holds every scene, with an empty id and label.
 */
export function levelOf(rows: ChapterRow[], level: SceneLevel): ChapterRow[] {
	if (level === "chapter") {
		return rows;
	}
	if (level === "row") {
		const scenes = new Set(rows.flatMap((row) => [...row.scenes]));
		return [{ id: "", label: "", scenes, depth: 0, heading: false }];
	}
	const folded: ChapterRow[] = [];
	for (const row of rows) {
		if (row.heading) {
			folded.push({ ...row, scenes: new Set(), heading: false });
		} else if (row.depth === 1) {
			row.scenes.forEach((id) =>
				folded[folded.length - 1].scenes.add(id),
			);
		} else {
			folded.push(row);
		}
	}
	return folded;
}

/** Whether the story has a part folder at its top level. */
export function hasParts(nodes: TreeNode[]): boolean {
	return nodes.some((node) => node.node === "folder" && node.kind === "part");
}
