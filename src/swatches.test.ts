import { describe, expect, test } from "vitest";
import { automatic, coloursOf, SWATCHES } from "./swatches";
import type { Swatch } from "./bindings/Swatch";
import type { TreeNode } from "./types";

function document(id: string, colour: Swatch | null) {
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
		colour,
	} as TreeNode;
}

describe("coloursOf", () => {
	test("finds chosen colours at any depth and skips the rest", () => {
		const tree = [
			document("mara", "sky"),
			{
				node: "folder",
				id: "part",
				name: "Part One",
				kind: "part",
				children: [document("ferry", "olive"), document("tide", null)],
				words: 0,
				pages: null,
				target: null,
				inBook: true,
			} as TreeNode,
		];
		expect([...coloursOf(tree)]).toEqual([
			["mara", "sky"],
			["ferry", "olive"],
		]);
	});
});

describe("automatic", () => {
	const ids = Array.from(
		{ length: 40 },
		(_, index) =>
			`4f1c2a7e-0000-4000-8000-${String(index).padStart(12, "0")}`,
	);

	test("gives one id the same swatch every time", () => {
		expect(automatic(ids[0])).toBe(automatic(ids[0]));
	});

	test("spreads ids across most of the swatches", () => {
		const picked = new Set(ids.map(automatic));
		expect(picked.size).toBeGreaterThanOrEqual(10);
		for (const swatch of picked) {
			expect(SWATCHES).toContain(swatch);
		}
	});
});
