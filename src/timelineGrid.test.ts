import { describe, expect, test } from "vitest";
import type { Mentionable } from "./lib/mentions";
import { runsOf } from "./runs";
import {
	chaptersOf,
	dropAt,
	gapAt,
	hasParts,
	hue,
	levelOf,
	markerAt,
	markerStepped,
	rowsOf,
	stepped,
	stretchesOf,
	subjectsOf,
	type ChapterRow,
	type TimelineRow,
} from "./timelineGrid";
import type { FolderKind, TreeNode } from "./types";
import type { SceneLevel } from "./bindings/SceneLevel";

function page(section: string, title: string, ...names: string[]): Mentionable {
	return {
		id: `${section}/${title}.md`,
		title,
		trail: [section],
		runs: runsOf(`# ${title}`),
		tags: [],
		names,
	};
}

function scene(id: string, text: string, tags: string[] = []): Mentionable {
	return {
		id,
		title: id,
		trail: ["Manuscript"],
		runs: runsOf(text),
		tags,
		names: [],
	};
}

/** Each row as its subject's title, or "-" for the scenes naming no one. */
function drawn(rows: TimelineRow[]): [string, string[]][] {
	return rows.map((row) => [row.subject?.title ?? "-", [...row.scenes]]);
}

const cast = [
	page("Characters", "Elena"),
	page("Characters", "Rose", "Rosie"),
	page("Locations", "Harbour"),
];

describe("timeline rows", () => {
	test("a scene naming two characters sits in both rows", () => {
		const documents = [...cast, scene("one", "Elena met Rose.")];

		expect(drawn(rowsOf(["one"], documents, "Characters", false))).toEqual([
			["Elena", ["one"]],
			["Rose", ["one"]],
		]);
	});

	test("rows come in the order their subject is first met in story order", () => {
		const documents = [
			...cast,
			scene("one", "Rose waited."),
			scene("two", "Elena came, and Rosie too."),
		];

		expect(
			drawn(rowsOf(["two", "one"], documents, "Characters", false)),
		).toEqual([
			["Elena", ["two"]],
			["Rose", ["two", "one"]],
		]);
	});

	test("scenes naming no one go in a last row, which is left out when there are none", () => {
		const documents = [
			...cast,
			scene("one", "The sea rose."),
			scene("two", "Elena slept."),
		];

		expect(
			drawn(rowsOf(["one", "two"], documents, "Characters", false)),
		).toEqual([
			["Elena", ["two"]],
			["-", ["one"]],
		]);
		expect(drawn(rowsOf(["two"], documents, "Characters", false))).toEqual([
			["Elena", ["two"]],
		]);
	});

	test("only the section asked for makes rows", () => {
		const documents = [...cast, scene("one", "Elena at the Harbour.")];

		expect(drawn(rowsOf(["one"], documents, "Locations", false))).toEqual([
			["Harbour", ["one"]],
		]);
	});

	test("a tag puts a scene in a row as a name does", () => {
		const documents = [...cast, scene("one", "Nobody spoke.", ["Rose"])];

		expect(drawn(rowsOf(["one"], documents, "Characters", false))).toEqual([
			["Rose", ["one"]],
		]);
	});

	test("a screenplay's cue in capitals counts", () => {
		const documents = [...cast, scene("one", "ELENA\nHello.")];

		expect(drawn(rowsOf(["one"], documents, "Characters", true))).toEqual([
			["Elena", ["one"]],
		]);
	});

	test("a hidden subject has no row, and its scenes do not move to the last one", () => {
		const documents = [
			...cast,
			scene("one", "Elena met Rose."),
			scene("two", "Rose alone."),
		];
		const hidden = new Set([cast[1].id]);

		expect(
			drawn(
				rowsOf(["one", "two"], documents, "Characters", false, hidden),
			),
		).toEqual([["Elena", ["one"]]]);
	});

	test("the row list offers every page in the section, by title", () => {
		const documents = [page("Characters", "Zoe"), ...cast];

		expect(
			subjectsOf(documents, "Characters").map((subject) => subject.title),
		).toEqual(["Elena", "Rose", "Zoe"]);
	});

	test("a scene the project has not read yet names no one", () => {
		expect(drawn(rowsOf(["gone"], cast, "Characters", false))).toEqual([
			["-", ["gone"]],
		]);
	});
});

describe("dropping a scene", () => {
	const order = ["a", "b", "c", "d"];

	test("a drop lands in the nearest gap, after the scene on its left", () => {
		expect(dropAt(260, 100, order, {}, "a")).toEqual({
			gap: 3,
			place: { after: "c" },
			before: "d",
			release: "first",
			next: "b",
		});
		expect(dropAt(140, 100, order, {}, "d")).toEqual({
			gap: 1,
			place: { after: "a" },
			before: "b",
			release: { after: "c" },
			next: null,
		});
	});

	test("a drop before the first scene puts it first", () => {
		expect(dropAt(-40, 100, order, {}, "c")).toEqual({
			gap: 0,
			place: "first",
			before: "a",
			release: { after: "b" },
			next: "d",
		});
	});

	test("a drop past the last scene has nothing on its right", () => {
		expect(dropAt(900, 100, order, {}, "a")).toEqual({
			gap: 4,
			place: { after: "d" },
			before: null,
			release: "first",
			next: "b",
		});
	});

	test("the next scene is the first past the ones placed after it", () => {
		// b and c were dragged after a, and d after b, so they move off with
		// a's spot and e is what came after them.
		const placed = {
			b: { after: "a" },
			c: { after: "b" },
			d: { after: "c" },
		};
		expect(dropAt(400, 100, [...order, "e"], placed, "b")?.next).toBe("e");
		expect(dropAt(400, 100, [...order, "e"], placed, "a")?.next).toBe("e");
	});

	test("either side of the scene itself is no drop", () => {
		expect(dropAt(100, 100, order, {}, "b")).toBeNull();
		expect(dropAt(200, 100, order, {}, "b")).toBeNull();
	});

	test("any other gap takes the drop, the one past its neighbour too", () => {
		expect(dropAt(300, 100, order, {}, "b")?.place).toEqual({ after: "c" });
		expect(dropAt(0, 100, order, {}, "c")?.place).toBe("first");
	});
});

describe("markers", () => {
	const order = ["a", "b", "c", "d", "e"];
	const later = { id: "m2", name: "Three years later", before: "d" };
	const summer = { id: "m1", name: "Summer", before: "a" };
	const gone = { id: "m3", name: "Cut", before: "zz" };

	test("a marker runs from its scene to the next marker or the end", () => {
		expect(
			stretchesOf([later, gone, summer], order).map(
				({ marker, from, to }) => [marker.name, from, to],
			),
		).toEqual([
			["Summer", 0, 3],
			["Three years later", 3, 5],
		]);
	});

	test("a marker goes before the scene right of the gap", () => {
		const stretches = stretchesOf([later], order);

		expect(markerAt(gapAt(140, 100, order.length), order, stretches)).toBe(
			"b",
		);
		expect(markerAt(0, order, stretches)).toBe("a");
	});

	test("no marker past the last scene or where one already starts", () => {
		const stretches = stretchesOf([later], order);

		expect(markerAt(5, order, stretches)).toBeNull();
		expect(markerAt(3, order, stretches)).toBeNull();
	});

	test("a marker steps one scene each way, but not past an end or another marker", () => {
		const stretches = stretchesOf([summer, later], order);
		const [first, second] = stretches;

		expect(markerStepped(first, -1, order, stretches)).toBeNull();
		expect(markerStepped(first, 1, order, stretches)).toBe("b");
		expect(markerStepped(second, -1, order, stretches)).toBe("c");
		expect(markerStepped(second, 1, order, stretches)).toBe("e");

		const last = stretchesOf([{ ...later, before: "e" }], order);
		expect(markerStepped(last[0], 1, order, last)).toBeNull();

		const touching = stretchesOf(
			[summer, { ...later, before: "b" }],
			order,
		);
		expect(markerStepped(touching[0], 1, order, touching)).toBeNull();
		expect(markerStepped(touching[1], -1, order, touching)).toBeNull();
	});
});

describe("moving a scene without a drag", () => {
	const order = ["a", "b", "c", "d"];

	test("one step lands the gap past the neighbour, as a drop there would", () => {
		expect(stepped(order, {}, "c", -1)).toEqual({
			gap: 1,
			place: { after: "a" },
			before: "b",
			release: { after: "b" },
			next: "d",
		});
		expect(stepped(order, {}, "b", 1)).toEqual({
			gap: 3,
			place: { after: "c" },
			before: "d",
			release: { after: "a" },
			next: "c",
		});
	});

	test("the first scene steps to first and the last to the end", () => {
		expect(stepped(order, {}, "b", -1)?.place).toBe("first");
		expect(stepped(order, {}, "c", 1)).toEqual({
			gap: 4,
			place: { after: "d" },
			before: null,
			release: { after: "b" },
			next: "d",
		});
	});

	test("nothing further at either end", () => {
		expect(stepped(order, {}, "a", -1)).toBeNull();
		expect(stepped(order, {}, "d", 1)).toBeNull();
		expect(stepped(order, {}, "zz", 1)).toBeNull();
	});
});

function leaf(id: string): TreeNode {
	return {
		node: "document",
		id,
		path: `${id}.md`,
		trail: [],
		title: id,
		target: null,
		words: 0,
		pages: null,
		inBook: true,
		colour: null,
	};
}

function folder(
	id: string,
	kind: FolderKind | null,
	children: TreeNode[],
): TreeNode {
	return {
		node: "folder",
		id,
		name: id,
		kind,
		children,
		words: 0,
		pages: null,
		target: null,
		inBook: true,
	};
}

// A heading reads "# Part", a chapter under it "  Chapter".
function shown(rows: ChapterRow[]) {
	return rows.map((row) => [
		`${row.heading ? "# " : ""}${row.depth === 1 ? "  " : ""}${row.label}`,
		[...row.scenes],
	]);
}

describe("rows by chapter", () => {
	// A prologue chapter, then Part One with a chapter folder and a chapter
	// that is one document, then Part Two, then the back matter.
	const novel = [
		folder("Front", "front-matter", [leaf("dedication")]),
		folder("Prologue", "chapter", [leaf("p1")]),
		folder("Part One", "part", [
			folder("Ferry", "chapter", [leaf("f1"), leaf("f2")]),
			leaf("Tide"),
		]),
		folder("Part Two", "part", [
			folder("Harbour", "chapter", [leaf("h1")]),
		]),
		folder("Back", "back-matter", [leaf("thanks")]),
	];
	const order = ["h1", "p1", "f1", "Tide", "f2"];

	test("chapters under their part's heading, a loose one where it sits", () => {
		expect(shown(chaptersOf(novel, order, false))).toEqual([
			["Prologue", ["p1"]],
			["# Part One", []],
			["  Ferry", ["f1", "f2"]],
			["  Tide", ["Tide"]],
			["# Part Two", []],
			["  Harbour", ["h1"]],
		]);
	});

	test("a hidden part takes its chapters", () => {
		expect(
			shown(chaptersOf(novel, order, false, new Set(["Part One"]))),
		).toEqual([
			["Prologue", ["p1"]],
			["# Part Two", []],
			["  Harbour", ["h1"]],
		]);
	});

	test("a hidden chapter leaves its part", () => {
		expect(
			shown(chaptersOf(novel, order, false, new Set(["Ferry"]))),
		).toEqual([
			["Prologue", ["p1"]],
			["# Part One", []],
			["  Tide", ["Tide"]],
			["# Part Two", []],
			["  Harbour", ["h1"]],
		]);
	});

	test("a part with no chapter left has no heading", () => {
		expect(
			shown(chaptersOf(novel, ["f1", "h1"], false, new Set(["Ferry"]))),
		).toEqual([
			["# Part Two", []],
			["  Harbour", ["h1"]],
		]);
	});

	test("a novel with no parts is flat", () => {
		const flat = [
			folder("One", "chapter", [leaf("o1")]),
			folder("Two", "chapter", [leaf("t1")]),
		];
		expect(shown(chaptersOf(flat, ["t1", "o1"], false))).toEqual([
			["One", ["o1"]],
			["Two", ["t1"]],
		]);
	});

	test("a screenplay's acts are flat, with a scene outside any act last", () => {
		const script = [
			leaf("cold open"),
			folder("Act One", "part", [leaf("s1"), leaf("s2")]),
		];
		const rows = chaptersOf(script, ["s1", "cold open", "s2"], true);
		expect(shown(rows)).toEqual([
			["Act One", ["s1", "s2"]],
			["", ["cold open"]],
		]);
		expect(rows[1].id).toBeNull();
	});

	test("a story's chapters and loose scenes", () => {
		const story = [
			folder("Arrival", "chapter", [leaf("a1")]),
			leaf("Interlude"),
		];
		expect(shown(chaptersOf(story, ["Interlude", "a1"], false))).toEqual([
			["Arrival", ["a1"]],
			["Interlude", ["Interlude"]],
		]);
	});

	describe("at each level", () => {
		const at = (level: SceneLevel, hidden?: Set<string>) =>
			levelOf(chaptersOf(novel, order, false, hidden), level);

		test("by chapter, the rows are unchanged", () => {
			const rows = chaptersOf(novel, order, false);
			expect(levelOf(rows, "chapter")).toEqual(rows);
		});

		test("by part, a part's chapters fold into one row", () => {
			const rows = at("part");
			expect(shown(rows)).toEqual([
				["Prologue", ["p1"]],
				["Part One", ["f1", "f2", "Tide"]],
				["Part Two", ["h1"]],
			]);
			expect(rows.map((row) => row.id)).toEqual([
				"Prologue",
				"Part One",
				"Part Two",
			]);
		});

		test("by part, a hidden chapter keeps its part's other scenes", () => {
			expect(shown(at("part", new Set(["Ferry"])))).toEqual([
				["Prologue", ["p1"]],
				["Part One", ["Tide"]],
				["Part Two", ["h1"]],
			]);
		});

		test("by part, a hidden part has no row", () => {
			expect(shown(at("part", new Set(["Part One"])))).toEqual([
				["Prologue", ["p1"]],
				["Part Two", ["h1"]],
			]);
		});

		test("one row holds every scene", () => {
			const rows = at("row");
			expect(shown(rows)).toEqual([
				["", ["p1", "f1", "f2", "Tide", "h1"]],
			]);
			expect(rows[0].id).toBe("");
		});

		test("one row leaves out a hidden chapter's scenes", () => {
			expect(shown(at("row", new Set(["Ferry"])))).toEqual([
				["", ["p1", "Tide", "h1"]],
			]);
		});

		test("a screenplay's acts stay flat by part, and fold into one row", () => {
			const script = [
				leaf("cold open"),
				folder("Act One", "part", [leaf("s1"), leaf("s2")]),
			];
			const rows = chaptersOf(script, ["s1", "cold open", "s2"], true);
			expect(levelOf(rows, "chapter")).toEqual(rows);
			expect(levelOf(rows, "part")).toEqual(rows);
			expect(shown(levelOf(rows, "row"))).toEqual([
				["", ["s1", "s2", "cold open"]],
			]);
		});
	});
});

describe("whether a story has parts", () => {
	test("a part folder at the top counts", () => {
		expect(
			hasParts([folder("Part One", "part", [leaf("a")]), leaf("b")]),
		).toBe(true);
	});

	test("chapters alone do not", () => {
		expect(hasParts([folder("One", "chapter", [leaf("a")])])).toBe(false);
	});

	test("front and back matter do not", () => {
		expect(
			hasParts([
				folder("Front", "front-matter", [leaf("a")]),
				folder("Back", "back-matter", [leaf("b")]),
			]),
		).toBe(false);
	});
});

describe("block colours", () => {
	test("markers take the five colours in turn", () => {
		expect([0, 1, 4, 5, 9].map(hue)).toEqual([1, 2, 5, 1, 5]);
	});
});
