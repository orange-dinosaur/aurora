import { describe, expect, test } from "vitest";
import {
	doing,
	flipped,
	fraction,
	offered,
	sized,
	warned,
	wrote,
} from "./exporting";

describe("offered", () => {
	const keys = (format: Parameters<typeof offered>[0]) =>
		offered(format).map((offer) => offer.key);

	test("a screenplay gets only the script formats", () => {
		expect(keys("screenplay")).toEqual(["fountain", "pdf", "fdx"]);
	});

	test("every other project gets only the book formats", () => {
		const books = ["markdown", "epub", "kepub", "docx", "text"];
		expect(keys("novel")).toEqual(books);
		expect(keys("short-stories")).toEqual(books);
	});
});

describe("flipped", () => {
	test("ticks a format that was not ticked", () => {
		expect(flipped([], "markdown")).toEqual(["markdown"]);
	});

	test("unticks one that was", () => {
		expect(flipped(["markdown"], "markdown")).toEqual([]);
	});
});

describe("sized", () => {
	test("says the scenes and the words", () => {
		expect(sized({ scenes: 400, words: 464941, pages: null })).toBe(
			"400 scenes · 464,941 words",
		);
	});

	test("does not make one of either plural", () => {
		expect(sized({ scenes: 1, words: 1, pages: null })).toBe(
			"1 scene · 1 word",
		);
	});

	test("says a screenplay's pages instead of its words", () => {
		expect(sized({ scenes: 48, words: 21300, pages: 112 })).toBe(
			"48 scenes · 112 pages",
		);
	});
});

describe("doing", () => {
	test("counts the scenes while reading them", () => {
		expect(
			doing({ stage: "reading", done: 120, total: 402, scenes: 401 }),
		).toBe("Reading scenes, 120 of 401");
	});

	test("names the file being written", () => {
		expect(
			doing({
				stage: "writing",
				done: 401,
				total: 402,
				name: "Ithaca.md",
			}),
		).toBe("Writing Ithaca.md");
	});
});

describe("fraction", () => {
	test("is the steps done over all of them", () => {
		expect(
			fraction({
				stage: "writing",
				done: 1,
				total: 4,
				name: "Ithaca.md",
			}),
		).toBe(0.25);
	});

	test("is nothing for an export with nothing to do", () => {
		expect(
			fraction({ stage: "reading", done: 0, total: 0, scenes: 0 }),
		).toBe(0);
	});
});

describe("wrote", () => {
	test("names the file and the folder", () => {
		expect(wrote(["Ithaca.md"], "/home/me/Exports")).toBe(
			"Wrote Ithaca.md to /home/me/Exports.",
		);
	});
});

describe("warned", () => {
	test("warns about an EPUB without a cover", () => {
		expect(warned(["markdown", "epub"], false)).toBe(
			"No cover: most libraries will show a blank tile.",
		);
	});

	test("warns about a KEPUB without a cover too", () => {
		expect(warned(["kepub"], false)).not.toBe("");
	});

	test("says nothing once there is a cover, or no EPUB", () => {
		expect(warned(["epub"], true)).toBe("");
		expect(warned(["markdown"], false)).toBe("");
	});
});
