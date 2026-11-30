import { describe, expect, test } from "vitest";
import type { Workspace } from "./bindings/Workspace";
import type { TreeNode } from "./types";
import { locate, remembered, reopen } from "./workspace";

function folder(name: string, children: TreeNode[] = []): TreeNode {
	return {
		node: "folder",
		id: `id-${name}`,
		name,
		kind: null,
		children,
		words: 0,
		pages: null,
		target: null,
		inBook: true,
	};
}

function document(path: string): TreeNode {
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
		inBook: true,
		colour: null,
	};
}

const tree = [
	folder("Manuscript", [
		folder("Chapter 1", [document("Manuscript/Chapter 1/Scene 1.md")]),
	]),
	folder("Characters", [document("Characters/Elena.md")]),
];

function saved(
	tabs: Workspace["tabs"],
	active: number | null = null,
): Workspace {
	return { tabs, active, beside: null };
}

describe("reopen", () => {
	test("brings back every kind of tab in its order", () => {
		const { tabs, active } = reopen(
			saved(
				[
					{
						kind: "document",
						id: "id-Manuscript/Chapter 1/Scene 1.md",
						caret: null,
						scroll: 0,
					},
					{ kind: "folder", id: "id-Chapter 1" },
					{ kind: "book" },
					{ kind: "trash" },
					{ kind: "tag", tag: "harbour" },
					{ kind: "subject", id: "id-Characters/Elena.md" },
				],
				1,
			),
			tree,
		);

		expect(tabs.map((tab) => tab.kind)).toEqual([
			"document",
			"folder",
			"book",
			"trash",
			"tag",
			"subject",
		]);
		expect(active).toBe(1);
	});

	test("drops a Search tab left from before Search moved to the panel", () => {
		const { tabs, active } = reopen(
			saved([{ kind: "search" }, { kind: "book" }], 1),
			tree,
		);

		expect(tabs.map((tab) => tab.kind)).toEqual(["book"]);
		expect(active).toBe(0);
	});

	test("rebuilds a folder the way the sidebar opens it", () => {
		const { tabs } = reopen(
			saved([{ kind: "folder", id: "id-Chapter 1" }]),
			tree,
		);

		expect(tabs[0]).toEqual({
			kind: "folder",
			folder: {
				id: "id-Chapter 1",
				name: "Chapter 1",
				kind: null,
				section: "Manuscript",
				trail: ["Manuscript", "Chapter 1"],
			},
		});
	});

	test("drops tabs whose document or folder has gone", () => {
		const { tabs, active } = reopen(
			saved(
				[
					{ kind: "book" },
					{ kind: "document", id: "id-gone", caret: null, scroll: 0 },
					{ kind: "folder", id: "id-gone" },
					{ kind: "subject", id: "id-gone" },
					{ kind: "trash" },
				],
				4,
			),
			tree,
		);

		expect(tabs.map((tab) => tab.kind)).toEqual(["book", "trash"]);
		expect(active).toBe(1);
	});

	test("puts the tab before a gone front tab in front", () => {
		const { active } = reopen(
			saved(
				[
					{ kind: "book" },
					{ kind: "document", id: "id-gone", caret: null, scroll: 0 },
					{ kind: "trash" },
				],
				1,
			),
			tree,
		);

		expect(active).toBe(0);
	});

	test("puts the first tab left in front when nothing came before", () => {
		const { active } = reopen(
			saved(
				[
					{ kind: "document", id: "id-gone", caret: null, scroll: 0 },
					{ kind: "trash" },
				],
				0,
			),
			tree,
		);

		expect(active).toBe(0);
	});

	test("brings a split back with its current side", () => {
		const back = reopen(
			{
				tabs: [
					{ kind: "book" },
					{ kind: "trash" },
					{ kind: "tag", tag: "harbour" },
				],
				active: 2,
				beside: { tab: 0, left: true },
			},
			tree,
		);

		expect(back.active).toBe(2);
		expect(back.beside).toEqual({ tab: 0, left: true });
	});

	test("lets the current side fill the page when the other has gone", () => {
		const back = reopen(
			{
				tabs: [
					{ kind: "document", id: "id-gone", caret: null, scroll: 0 },
					{ kind: "trash" },
				],
				active: 1,
				beside: { tab: 0, left: true },
			},
			tree,
		);

		expect(back.active).toBe(0);
		expect(back.beside).toBeNull();
	});

	test("lets the other side fill the page when the current has gone", () => {
		const back = reopen(
			{
				tabs: [
					{ kind: "book" },
					{ kind: "trash" },
					{ kind: "document", id: "id-gone", caret: null, scroll: 0 },
				],
				active: 2,
				beside: { tab: 0, left: true },
			},
			tree,
		);

		expect(back.tabs.map((tab) => tab.kind)).toEqual(["book", "trash"]);
		expect(back.active).toBe(0);
		expect(back.beside).toBeNull();
	});

	test("has nothing in front when every tab has gone", () => {
		const { tabs, active } = reopen(
			saved([{ kind: "folder", id: "id-gone" }], 0),
			tree,
		);

		expect(tabs).toEqual([]);
		expect(active).toBeNull();
	});
});

describe("remembered", () => {
	test("goes back through reopen unchanged", () => {
		const { tabs } = reopen(
			saved([
				{ kind: "folder", id: "id-Chapter 1" },
				{ kind: "tag", tag: "harbour" },
				{ kind: "subject", id: "id-Characters/Elena.md" },
			]),
			tree,
		);
		const keyed = tabs.map((tab, index) => ({
			...tab,
			key: String(index),
		}));

		expect(remembered(keyed, "2")).toEqual(
			saved(
				[
					{ kind: "folder", id: "id-Chapter 1" },
					{ kind: "tag", tag: "harbour" },
					{ kind: "subject", id: "id-Characters/Elena.md" },
				],
				2,
			),
		);
	});

	test("has nothing in front when no tab is active", () => {
		expect(
			remembered([{ kind: "book", key: "1" }], null).active,
		).toBeNull();
	});

	test("keeps a split by tab position", () => {
		const keyed = [
			{ kind: "book" as const, key: "a" },
			{ kind: "trash" as const, key: "b" },
		];

		expect(
			remembered(keyed, "b", new Map(), { key: "a", left: false }),
		).toEqual({
			tabs: [{ kind: "book" }, { kind: "trash" }],
			active: 1,
			beside: { tab: 0, left: false },
		});
	});

	test("keeps a split with an empty side as the tab showing", () => {
		const keyed = [{ kind: "book" as const, key: "a" }];

		expect(
			remembered(keyed, null, new Map(), { key: "a", left: true }),
		).toEqual({ tabs: [{ kind: "book" }], active: 0, beside: null });
	});

	test("keeps where each document was left", () => {
		const { tabs } = reopen(
			saved([
				{
					kind: "document",
					id: "id-Manuscript/Chapter 1/Scene 1.md",
					caret: null,
					scroll: 0,
				},
			]),
			tree,
		);
		const keyed = tabs.map((tab) => ({ ...tab, key: "1" }));
		const place = { caret: { paragraph: 4, offset: 12 }, scroll: 900 };

		expect(
			remembered(
				keyed,
				"1",
				new Map([["id-Manuscript/Chapter 1/Scene 1.md", place]]),
			).tabs,
		).toEqual([
			{
				kind: "document",
				id: "id-Manuscript/Chapter 1/Scene 1.md",
				...place,
			},
		]);
	});
});

describe("locate", () => {
	test("finds the run an offset falls in", () => {
		expect(locate([5, 3, 4], 7)).toEqual({ run: 1, offset: 2 });
	});

	test("puts a seam at the end of the first run", () => {
		expect(locate([5, 3], 5)).toEqual({ run: 0, offset: 5 });
	});

	test("lands at the end when the text has shrunk", () => {
		expect(locate([5, 3], 40)).toEqual({ run: 1, offset: 3 });
	});

	test("finds nothing in an empty list", () => {
		expect(locate([], 4)).toBeNull();
	});
});
