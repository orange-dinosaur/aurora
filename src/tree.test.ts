import { describe, expect, test } from "vitest";
import {
	destinations,
	documentsOf,
	firstScene,
	folded,
	foldersAbove,
	folderOf,
	inManuscript,
	inside,
	pagesBy,
	pruned,
	rows,
	sections,
	treeStep,
	wordsIn,
} from "./tree";
import type { Moving } from "./tree";

describe("what a key does on a binder row", () => {
	// A section, a part in it, a scene in the part, then a second section.
	const depths = [-1, 0, 1, -1];

	test("Down and Up move one row and stop at the ends", () => {
		expect(treeStep("ArrowDown", 1, depths, true)).toEqual({
			kind: "go",
			to: 2,
		});
		expect(treeStep("ArrowUp", 0, depths, true)).toBeNull();
		expect(treeStep("ArrowDown", 3, depths, false)).toBeNull();
	});

	test("Right opens a shut folder, then steps into it", () => {
		expect(treeStep("ArrowRight", 3, depths, false)).toEqual({
			kind: "toggle",
		});
		expect(treeStep("ArrowRight", 1, depths, true)).toEqual({
			kind: "go",
			to: 2,
		});
		expect(treeStep("ArrowRight", 2, depths, null)).toBeNull();
	});

	test("Left closes an open folder, otherwise climbs to the parent", () => {
		expect(treeStep("ArrowLeft", 1, depths, true)).toEqual({
			kind: "toggle",
		});
		expect(treeStep("ArrowLeft", 2, depths, null)).toEqual({
			kind: "go",
			to: 1,
		});
		expect(treeStep("ArrowLeft", 0, depths, false)).toBeNull();
	});

	test("Space folds a folder; Enter is left to the row's button", () => {
		expect(treeStep(" ", 1, depths, true)).toEqual({ kind: "toggle" });
		expect(treeStep(" ", 3, depths, false)).toEqual({ kind: "toggle" });
		expect(treeStep(" ", 2, depths, null)).toBeNull();
		expect(treeStep("Enter", 1, depths, true)).toBeNull();
		expect(treeStep("Enter", 2, depths, null)).toBeNull();
	});
});
import type { FolderKind, TreeNode } from "./types";

function folder(
	name: string,
	children: TreeNode[] = [],
	kind: FolderKind | null = null,
	inBook = true,
): TreeNode {
	return {
		node: "folder",
		id: `id-${name}`,
		name,
		kind,
		children,
		words: 0,
		pages: null,
		target: null,
		inBook,
	};
}

/** A document written as the path it sits at, the way Rust sends it. */
function document(path: string, inBook = true): TreeNode {
	const name = path.slice(path.lastIndexOf("/") + 1);
	return {
		node: "document",
		id: `id-${path}`,
		path,
		trail: path.split("/").slice(0, -1),
		title: name.replace(/\.md$/, ""),
		target: null,
		words: 0,
		pages: null,
		inBook,
		colour: null,
	};
}

/** A row as `kind name depth`, which is what the sidebar draws. */
function drawn(nodes: TreeNode[], open: ReadonlySet<string> | null = null) {
	return rows(nodes, "root", open).map((row) =>
		row.kind === "folder"
			? `folder ${row.name} ${row.depth}`
			: `document ${row.document.title} ${row.depth}`,
	);
}

describe("laying a level out as rows", () => {
	test("a folder holding nothing has no rows", () => {
		expect(rows([], "root")).toEqual([]);
	});

	test("documents keep the order they are given", () => {
		const section = [
			document("Manuscript/Chapter 1.md"),
			document("Manuscript/Chapter 2.md"),
		];
		expect(drawn(section)).toEqual([
			"document Chapter 1 0",
			"document Chapter 2 0",
		]);
	});

	test("a folder nobody has opened keeps what it holds to itself", () => {
		const section = [
			folder("Part One", [
				document("Manuscript/Part One/Chapter 1.md"),
				folder("Chapter Two", [
					document("Manuscript/Part One/Chapter Two/Scene.md"),
				]),
			]),
			document("Manuscript/Epilogue.md"),
		];

		expect(drawn(section, new Set())).toEqual([
			"folder Part One 0",
			"document Epilogue 0",
		]);

		expect(drawn(section, new Set(["id-Part One"]))).toEqual([
			"folder Part One 0",
			"document Chapter 1 1",
			"folder Chapter Two 1",
			"document Epilogue 0",
		]);
	});

	test("a row out of the book is drawn faint, and so is everything in it", () => {
		const section = [
			folder("Part One", [
				document("Manuscript/Part One/Chapter 1.md"),
				folder(
					"Chapter Two",
					[document("Manuscript/Part One/Chapter Two/Scene.md")],
					null,
					false,
				),
			]),
			document("Manuscript/Epilogue.md", false),
			document("Manuscript/Afterword.md"),
		];

		expect(
			rows(section, "root").map((row) => [
				row.kind === "folder" ? row.name : row.document.title,
				row.dim,
			]),
		).toEqual([
			["Part One", false],
			["Chapter 1", false],
			["Chapter Two", true],
			["Scene", true],
			["Epilogue", true],
			["Afterword", false],
		]);
	});

	test("a folder is followed by what it holds, one level deeper", () => {
		const section = [
			folder("Part One", [
				document("Manuscript/Part One/Chapter 1.md"),
				folder("Chapter Two", [
					document("Manuscript/Part One/Chapter Two/Scene.md"),
				]),
			]),
			document("Manuscript/Epilogue.md"),
		];

		expect(drawn(section)).toEqual([
			"folder Part One 0",
			"document Chapter 1 1",
			"folder Chapter Two 1",
			"document Scene 2",
			"document Epilogue 0",
		]);
	});

	test("a row is numbered among the nodes beside it, not among all of them", () => {
		const section = [
			folder("Part One", [
				document("Manuscript/Part One/Chapter 1.md"),
				document("Manuscript/Part One/Chapter 2.md"),
			]),
			document("Manuscript/Epilogue.md"),
		];

		expect(rows(section, "root").map((row) => row.index)).toEqual([
			0, 0, 1, 1,
		]);
		expect(rows(section, "root").map((row) => row.siblings)).toEqual([
			2, 2, 2, 2,
		]);
	});

	test("a row's group is the folder holding it", () => {
		const section = [
			folder("Part One", [document("Manuscript/Part One/Chapter 1.md")]),
		];

		expect(rows(section, "root").map((row) => row.group)).toEqual([
			"root",
			"id-Part One",
		]);
	});

	test("a document row carries the view Rust sent", () => {
		const [row] = rows([document("Notes/Ideas.md")], "root");

		expect(row).toMatchObject({
			kind: "document",
			document: {
				id: "id-Notes/Ideas.md",
				path: "Notes/Ideas.md",
				trail: ["Notes"],
				title: "Ideas",
				target: null,
			},
		});
	});
});

describe("which rows keep their count in view", () => {
	test("every row in the Manuscript does, however deep", () => {
		const manuscript = [
			folder("Part One", [document("Manuscript/Part One/Chapter 1.md")]),
			document("Manuscript/Epilogue.md"),
		];
		const laid = rows(manuscript, "g", null, 0, ["Manuscript"]);
		expect(laid).toHaveLength(3);
		expect(laid.every(inManuscript)).toBe(true);
	});

	test("rows in any other section do not", () => {
		const characters = [
			folder("Minor", [document("Characters/Minor/Argos.md")]),
			document("Characters/Elena.md"),
		];
		const laid = rows(characters, "g", null, 0, ["Characters"]);
		expect(laid.some(inManuscript)).toBe(false);
	});

	test("a document row carries the words Rust counted", () => {
		const node = { ...document("Manuscript/Chapter 1.md"), words: 1_204 };
		const [row] = rows([node], "g");
		expect(row.kind === "document" && row.words).toBe(1_204);
	});
});

describe("what a folder is drawn holding", () => {
	const tree = [
		folder("Research", [
			document("Notes/Research/Reading.md"),
			folder("Sources", [document("Notes/Research/Sources/Letters.md")]),
		]),
		folder("Ideas", [document("Notes/Ideas/Names.md")]),
	];

	test("everything under it, however deep, and nothing beside it", () => {
		expect([...inside(rows(tree, "root"), "id-Research")]).toEqual([
			"id-Notes/Research/Reading.md",
			"id-Sources",
			"id-Notes/Research/Sources/Letters.md",
		]);
	});

	test("a folder drawn shut holds nothing", () => {
		const shut = rows(tree, "root", new Set());
		expect(inside(shut, "id-Research").size).toBe(0);
	});

	test("a folder that is not on the list holds nothing", () => {
		expect(inside(rows(tree, "root"), "id-Sketches").size).toBe(0);
	});
});

describe("reading the top of the tree", () => {
	test("the sections are the folders, and a loose document is not one", () => {
		const tree = [
			folder("Manuscript"),
			document("Stray.md"),
			folder("Notes"),
		];

		expect(sections(tree).map((section) => section.name)).toEqual([
			"Manuscript",
			"Notes",
		]);
	});
});

describe("choosing somewhere to move to", () => {
	// A Manuscript with a part, a chapter inside it and a chapter beside it,
	// plus a plain folder in another section.
	const project: TreeNode[] = [
		folder("Manuscript", [
			folder("Part One", [folder("Chapter 1", [], "chapter")], "part"),
			folder("Chapter 9", [], "chapter"),
			document("Manuscript/Prologue.md"),
		]),
		folder("Notes", [folder("Research")]),
	];

	/** Each destination as `name` or `name (no)` when it is refused. */
	function offered(moving: Moving) {
		return destinations(project, moving).map(
			(where) =>
				`${"  ".repeat(where.depth)}${where.name}${where.allowed ? "" : " (no)"}`,
		);
	}

	test("every folder is listed, in the order the tree holds them", () => {
		expect(
			offered({
				id: "id-Manuscript/Prologue.md",
				kind: null,
				folder: false,
				from: "id-Manuscript",
			}),
		).toEqual([
			"Manuscript (no)",
			"  Part One",
			"    Chapter 1",
			"  Chapter 9",
			"Notes",
			"  Research",
		]);
	});

	test("a document may go anywhere but the folder it is already in", () => {
		const where = destinations(project, {
			id: "id-Manuscript/Prologue.md",
			kind: null,
			folder: false,
			from: "id-Chapter 9",
		});

		expect(
			where.filter((one) => !one.allowed).map((one) => one.name),
		).toEqual(["Chapter 9"]);
	});

	test("a part may only go directly in the Manuscript", () => {
		expect(
			offered({
				id: "id-Part One",
				kind: "part",
				folder: true,
				from: "id-Manuscript",
			}),
		).toEqual([
			// Its own subtree is gone, and the Manuscript is where it already
			// sits.
			"Manuscript (no)",
			"  Chapter 9 (no)",
			"Notes (no)",
			"  Research (no)",
		]);
	});

	test("a chapter may go in the Manuscript or in a part", () => {
		expect(
			offered({
				id: "id-Chapter 9",
				kind: "chapter",
				folder: true,
				from: "id-Part One",
			}),
		).toEqual([
			"Manuscript",
			// Where it already is, and a chapter holds no folders.
			"  Part One (no)",
			"    Chapter 1 (no)",
			"Notes (no)",
			"  Research (no)",
		]);
	});

	test("a folder with no kind is refused by the whole Manuscript", () => {
		expect(
			offered({
				id: "id-Research",
				kind: null,
				folder: true,
				from: "id-Notes",
			}),
		).toEqual([
			"Manuscript (no)",
			"  Part One (no)",
			"    Chapter 1 (no)",
			"  Chapter 9 (no)",
			"Notes (no)",
		]);
	});

	test("a folder is never offered itself or anything it holds", () => {
		expect(
			destinations(project, {
				id: "id-Part One",
				kind: "part",
				folder: true,
				from: "id-Manuscript",
			}).map((where) => where.name),
		).not.toContain("Chapter 1");
	});

	test("a destination says how many nodes it holds, which is the end of it", () => {
		const where = destinations(project, {
			id: "id-Research",
			kind: null,
			folder: true,
			from: "id-Notes",
		});

		expect(where.find((one) => one.name === "Manuscript")?.children).toBe(
			3,
		);
	});
});

describe("each scene's pages", () => {
	test("come keyed by id from however deep, leaving out what has none", () => {
		const scene = {
			...document("Manuscript/Act One/Opening.md"),
			pages: 1.5,
		};
		const tree = [
			folder("Manuscript", [folder("Act One", [scene])]),
			folder("Notes", [document("Notes/Ideas.md")]),
		];
		expect(pagesBy(tree)).toEqual(new Map([[scene.id, 1.5]]));
	});
});

describe("every document in the tree", () => {
	test("they come back in the order a walk meets them, however deep", () => {
		const tree = [
			folder("Manuscript", [
				document("Manuscript/Scene 1.md"),
				folder("Part One", [
					document("Manuscript/Part One/Landfall.md"),
				]),
			]),
			folder("Notes", [document("Notes/Ideas.md")]),
		];

		expect(documentsOf(tree).map((doc) => doc.path)).toEqual([
			"Manuscript/Scene 1.md",
			"Manuscript/Part One/Landfall.md",
			"Notes/Ideas.md",
		]);
	});
});

describe("the first scene of a new project", () => {
	test("a single scene opens on it", () => {
		const tree = [
			folder("Manuscript", [document("Manuscript/Scene 1.md")]),
			folder("Notes", [document("Notes/Notes.md")]),
		];
		expect(firstScene(tree)?.path).toBe("Manuscript/Scene 1.md");
	});

	test("a structure opens on its first chapter's first scene", () => {
		const tree = [
			folder("Manuscript", [
				folder(
					"Act One",
					[
						folder(
							"Chapter 1",
							[
								document(
									"Manuscript/Act One/Chapter 1/Scene 1.md",
								),
								document(
									"Manuscript/Act One/Chapter 1/Scene 2.md",
								),
							],
							"chapter",
						),
					],
					"part",
				),
			]),
		];
		expect(firstScene(tree)?.path).toBe(
			"Manuscript/Act One/Chapter 1/Scene 1.md",
		);
	});

	test("chapters without scenes open on the first chapter", () => {
		const tree = [
			folder("Manuscript", [
				folder(
					"Part One",
					[document("Manuscript/Part One/Chapter 1.md")],
					"part",
				),
			]),
		];
		expect(firstScene(tree)?.path).toBe("Manuscript/Part One/Chapter 1.md");
	});

	test("front matter is passed over", () => {
		const tree = [
			folder("Manuscript", [
				folder(
					"Front Matter",
					[document("Manuscript/Front Matter/Dedication.md")],
					"front-matter",
				),
				folder(
					"Act One",
					[document("Manuscript/Act One/Chapter 1.md")],
					"part",
				),
			]),
		];
		expect(firstScene(tree)?.path).toBe("Manuscript/Act One/Chapter 1.md");
	});

	test("the folders above it are named outermost first", () => {
		const tree = [
			folder("Manuscript", [
				folder(
					"Act One",
					[
						folder(
							"Chapter 1",
							[
								document(
									"Manuscript/Act One/Chapter 1/Scene 1.md",
								),
							],
							"chapter",
						),
					],
					"part",
				),
			]),
		];
		expect(
			foldersAbove(tree, "id-Manuscript/Act One/Chapter 1/Scene 1.md"),
		).toEqual(["id-Manuscript", "id-Act One", "id-Chapter 1"]);
		expect(foldersAbove(tree, "id-nowhere")).toEqual([]);
	});

	test("an empty Manuscript has nothing to open", () => {
		expect(firstScene([folder("Manuscript")])).toBeNull();
		expect(firstScene([])).toBeNull();
	});
});

describe("finding a folder to look inside", () => {
	test("it comes back with everything under it, at any depth", () => {
		const tree = [
			folder("Manuscript", [
				folder("Part One", [
					folder("Chapter 2", [
						document("Manuscript/Part One/Chapter 2/Scene.md"),
					]),
				]),
			]),
		];

		const found = folderOf(tree, "id-Chapter 2");

		expect(found?.name).toBe("Chapter 2");
		expect(documentsOf(found?.children ?? [])).toHaveLength(1);
	});

	test("an id the tree does not have, or a document's, is nothing", () => {
		const tree = [folder("Notes", [document("Notes/Ideas.md")])];

		expect(folderOf(tree, "id-Notes/Ideas.md")).toBeNull();
		expect(folderOf(tree, "id-nowhere")).toBeNull();
	});
});

describe("counting a whole project", () => {
	/** A section carrying the count Rust sends with it. */
	function section(name: string, words: number): TreeNode {
		return {
			node: "folder",
			id: `id-${name}`,
			name,
			kind: null,
			children: [],
			words,
			pages: null,
			target: null,
			inBook: true,
		};
	}

	test("the project's words are its sections' words", () => {
		const tree = [section("Manuscript", 12000), section("Notes", 340)];

		expect(wordsIn(tree)).toBe(12340);
	});

	test("a project with nothing in it holds no words", () => {
		expect(wordsIn([])).toBe(0);
	});
});

describe("forgetting folders that have gone", () => {
	const tree = [folder("Manuscript", [folder("Part One")])];

	test("an open folder the tree no longer has is dropped", () => {
		const open = new Set(["id-Manuscript", "id-Gone", "id-Part One"]);

		expect([...pruned(open, tree)].sort()).toEqual([
			"id-Manuscript",
			"id-Part One",
		]);
	});

	test("an id that names a document is dropped too", () => {
		const withDocument = [folder("Notes", [document("Notes/Ideas.md")])];

		expect([
			...pruned(new Set(["id-Notes/Ideas.md"]), withDocument),
		]).toEqual([]);
	});
});

describe("folding every section at once", () => {
	const tree = [folder("Manuscript"), folder("Notes")];

	test("one section open folds them all", () => {
		const open = new Set(["id-Manuscript", "id-Part One"]);

		expect([...folded(open, tree)]).toEqual(["id-Part One"]);
	});

	test("none open opens them all", () => {
		const open = new Set(["id-Part One"]);

		expect([...folded(open, tree)].sort()).toEqual([
			"id-Manuscript",
			"id-Notes",
			"id-Part One",
		]);
	});

	test("a part keeps its state through both", () => {
		const open = new Set(["id-Manuscript", "id-Part One"]);

		expect([...folded(folded(open, tree), tree)].sort()).toEqual([
			"id-Manuscript",
			"id-Notes",
			"id-Part One",
		]);
	});
});
