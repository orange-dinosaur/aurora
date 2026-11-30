import { describe, expect, test } from "vitest";
import { automatic, SWATCHES } from "./swatches";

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
