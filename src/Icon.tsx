import type { ReactNode } from "react";

export type IconName =
	| "search"
	| "contrast"
	| "arrows-vertical"
	| "play"
	| "chevron-down"
	| "chevron-left"
	| "chevron-right"
	| "arrow-left-right"
	| "panel-left"
	| "folder"
	| "book"
	| "link"
	| "plus"
	| "tag"
	| "trash"
	| "user"
	| "x"
	| "sun"
	| "moon"
	| "more-vertical"
	| "more-horizontal"
	| "card"
	| "quote"
	| "bars"
	| "gantt"
	| "layers"
	| "check"
	| "pencil"
	| "clapperboard"
	| "copy"
	| "layout-grid"
	| "list"
	| "file"
	| "eye"
	| "eye-off";

// Lucide's geometry, on its 24-unit grid. Anything added here should be traced
// from the same set rather than drawn by eye, or the family stops reading as
// one hand.
const SHAPES: Record<IconName, ReactNode> = {
	search: (
		<>
			<circle cx="11" cy="11" r="8" />
			<path d="m21 21-4.3-4.3" />
		</>
	),
	// The one shape drawn part solid: read as an outline it is a circle beside
	// a D, and says nothing about dimming.
	contrast: (
		<>
			<circle cx="12" cy="12" r="10" />
			<path d="M12 18a6 6 0 0 1 0-12v12z" fill="currentColor" />
		</>
	),
	"arrows-vertical": (
		<>
			<path d="M12 2v20" />
			<path d="m8 6 4-4 4 4" />
			<path d="m8 18 4 4 4-4" />
		</>
	),
	play: <path d="M6 3l14 9-14 9Z" />,
	"chevron-down": <path d="m6 9 6 6 6-6" />,
	"chevron-left": <path d="m15 18-6-6 6-6" />,
	"chevron-right": <path d="m9 18 6-6-6-6" />,
	"arrow-left-right": (
		<>
			<path d="m8 3-4 4 4 4" />
			<path d="M4 7h16" />
			<path d="m16 21 4-4-4-4" />
			<path d="M20 17H4" />
		</>
	),
	link: (
		<>
			<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
			<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
		</>
	),
	folder: (
		<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
	),
	book: (
		<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
	),
	"panel-left": (
		<>
			<rect x="3" y="3" width="18" height="18" rx="2" />
			<path d="M9 3v18" />
		</>
	),
	plus: <path d="M5 12h14M12 5v14" />,
	// The hole in the label is a dot rather than a ring: at 16px an outlined
	// circle of this size fills in anyway.
	tag: (
		<>
			<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
			<circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
		</>
	),
	trash: (
		<>
			<path d="M3 6h18" />
			<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
			<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
			<path d="M10 11v6M14 11v6" />
		</>
	),
	user: (
		<>
			<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
			<circle cx="12" cy="7" r="4" />
		</>
	),
	x: <path d="M18 6 6 18M6 6l12 12" />,
	// The theme button wears whichever of these it is about to bring on. The
	// mock draws the half-filled circle for it, but that shape is already the
	// editor's focus mode here, and one glyph cannot mean two things in one
	// window.
	sun: (
		<>
			<circle cx="12" cy="12" r="4" />
			<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
		</>
	),
	moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
	"more-vertical": (
		<>
			<circle cx="12" cy="5" r="1" />
			<circle cx="12" cy="12" r="1" />
			<circle cx="12" cy="19" r="1" />
		</>
	),
	"more-horizontal": (
		<>
			<circle cx="5" cy="12" r="1" />
			<circle cx="12" cy="12" r="1" />
			<circle cx="19" cy="12" r="1" />
		</>
	),
	// The rail's, with `tag` for Info. The bars are the mock's own.
	card: (
		<>
			<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" />
			<path d="M15 3v4a2 2 0 0 0 2 2h4" />
		</>
	),
	quote: (
		<>
			<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" />
			<path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" />
		</>
	),
	bars: (
		<>
			<rect x="3" y="12" width="4.5" height="9" rx="1" />
			<rect x="9.75" y="7" width="4.5" height="14" rx="1" />
			<rect x="16.5" y="3" width="4.5" height="18" rx="1" />
		</>
	),
	clapperboard: (
		<>
			<path d="m12.296 3.464 3.02 3.956" />
			<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z" />
			<path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
			<path d="m6.18 5.276 3.1 3.899" />
		</>
	),
	copy: (
		<>
			<rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
			<path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
		</>
	),
	"layout-grid": (
		<>
			<rect width="7" height="7" x="3" y="3" rx="1" />
			<rect width="7" height="7" x="14" y="3" rx="1" />
			<rect width="7" height="7" x="14" y="14" rx="1" />
			<rect width="7" height="7" x="3" y="14" rx="1" />
		</>
	),
	list: (
		<>
			<path d="M3 5h.01" />
			<path d="M3 12h.01" />
			<path d="M3 19h.01" />
			<path d="M8 5h13" />
			<path d="M8 12h13" />
			<path d="M8 19h13" />
		</>
	),
	// Lucide's chart-gantt, for the timeline.
	gantt: (
		<>
			<path d="M10 6h8" />
			<path d="M12 16h6" />
			<path d="M3 3v16a2 2 0 0 0 2 2h16" />
			<path d="M8 11h7" />
		</>
	),
	layers: (
		<>
			<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" />
			<path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" />
			<path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" />
		</>
	),
	check: <path d="M20 6 9 17l-5-5" />,
	pencil: (
		<>
			<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
			<path d="m15 5 4 4" />
		</>
	),
	file: (
		<>
			<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
			<path d="M14 2v5a1 1 0 0 0 1 1h5" />
		</>
	),
	eye: (
		<>
			<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
			<circle cx="12" cy="12" r="3" />
		</>
	),
	"eye-off": (
		<>
			<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
			<path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
			<path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
			<path d="m2 2 20 20" />
		</>
	),
};

/** Decorative by definition: every button carrying one keeps the label that
 * names it, so the icon has nothing left to say to a screen reader. The size
 * here is the one the interface uses; a caller wanting another passes a class
 * and sets it there. */
export default function Icon({
	name,
	className,
}: {
	name: IconName;
	className?: string;
}) {
	return (
		<svg
			className={className === undefined ? "icon" : `icon ${className}`}
			viewBox="0 0 24 24"
			width="16"
			height="16"
			fill="none"
			stroke="currentColor"
			/* In grid units, and the grid is drawn at two thirds size, so this
			   is the 1.4px the design asks for. */
			strokeWidth="2.1"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			{SHAPES[name]}
		</svg>
	);
}
