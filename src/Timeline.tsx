// Every scene of the Manuscript, or of one story in a collection, laid out
// left to right in story order, once in each row whose character or place it
// names. It stands over the binder and the tabs, and Escape goes back to them.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
	CSSProperties,
	DragEvent,
	MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import type { DocumentSummary } from "./bindings/DocumentSummary";
import type { Marker } from "./bindings/Marker";
import type { Swatch } from "./bindings/Swatch";
import type { Timeline as Laid } from "./bindings/Timeline";
import type { SceneLevel } from "./bindings/SceneLevel";
import type { TimelineView } from "./bindings/TimelineView";
import { useCorpus } from "./corpus";
import { failure } from "./errors";
import Icon from "./Icon";
import { counted, previewed } from "./cards";
import { list, parse } from "./frontmatter";
import { inward } from "./lib/overflow";
import { settle, spots, type Spots } from "./lib/settle";
import Menu, {
	MenuItem,
	PointerMenu,
	useDismissal,
	pointOf,
	useRightClick,
	type Point,
} from "./Menu";
import ColourPicker, { type Colouring } from "./ColourPicker";
import { documentTree, setDocumentColour } from "./documents";
import NameField from "./NameField";
import { useFormat } from "./projectFormat";
import {
	dropAt,
	gapAt,
	hue,
	markerAt,
	markerStepped,
	rowsOf,
	stepped,
	stretchesOf,
	subjectsOf,
	childrenOf,
	chaptersOf,
	hasParts,
	levelOf,
	type Drop,
} from "./timelineGrid";
import { automatic, coloursOf, swatchVar } from "./swatches";
import type { FolderRef } from "./tree";
import type { TreeNode } from "./types";

type Props = {
	root: string;
	folder: FolderRef;
	changed: number;
	live: Map<string, string>;
	onBack: () => void;
	onOpen: (scene: DocumentSummary) => void;
	/** The tree changed, so the binder and every listing read it again. */
	onChanged: () => void;
};

/** Whose colour the colour menu is open on, and where. */
type Tinting = {
	at: Point;
	id: string;
	name: string;
	without: Colouring["without"];
};

/** A scene's card, open under the block that was clicked. */
type Opened = { scene: DocumentSummary; at: Point; from: HTMLElement };

type Read =
	| { kind: "reading" }
	| { kind: "ready"; laid: Laid }
	| { kind: "failed"; message: string };

/** What is being dragged: a scene's block or a marker's band. */
type Dragged = { kind: "scene" | "marker"; id: string };

/** A command that would carry out the drop, and its arguments past `root`. */
type Call = [string, Record<string, unknown>];

/** The name field, open on a gap for a new marker or on a marker. */
type Naming = { kind: "new"; gap: number } | { kind: "rename"; marker: Marker };

/** A row a scene sits in, as its card lists it. Null colour for "No one". */
type Who = { key: string; name: string; colour: string | null };

/** A colour as `--c`, which a row, its blocks and its swatch draw with. */
function tinted(colour: string): CSSProperties {
	return { "--c": colour } as CSSProperties;
}

const STEPS: Partial<Record<string, -1 | 1>> = { ArrowLeft: -1, ArrowRight: 1 };

const HINTS = {
	rest: "Hover between two numbers and press + to add a marker. Right-click a marker to rename, move earlier, move later or delete it.",
	card: "Click a block for its card. Drag it sideways, or press Alt ← and Alt → on it, to move it in the story.",
	drag: "Drop between two scenes. Escape puts it back.",
	naming: "Name the marker. Enter saves, Escape cancels.",
};

const FRESH: TimelineView = {
	rows: "characters",
	level: "row",
	hiddenCharacters: [],
	hiddenLocations: [],
	hiddenChapters: [],
};

/** What each side of the switch reads from and says. */
const SIDES = {
	characters: {
		section: "Characters",
		label: "Characters",
		none: "No one",
		hidden: "hiddenCharacters",
	},
	locations: {
		section: "Locations",
		label: "Locations",
		none: "Nowhere",
		hidden: "hiddenLocations",
	},
	// Grouped by the binder, not by subject. Only a screenplay's acts have a
	// row of none.
	scenes: {
		section: null,
		label: "Scenes",
		none: "No act",
		hidden: "hiddenChapters",
	},
} as const;

const ROWS = ["characters", "locations", "scenes"] as const;

type Rows = (typeof ROWS)[number];

/** One row as drawn, whichever view it came from. */
type Drawn = {
	key: string;
	label: string;
	scenes: Set<string>;
	/** The character or place it is about, whose colour it takes. */
	subject: string | null;
	/** "No one", "Nowhere" or "No act", drawn grey. */
	none: boolean;
	/** A chapter set in under its part. */
	depth?: 0 | 1;
	/** A part, which names its chapters and holds no blocks. */
	heading?: boolean;
};

export default function Timeline({
	root,
	folder,
	changed,
	live,
	onBack,
	onOpen,
	onChanged,
}: Props) {
	const [read, setRead] = useState<Read>({ kind: "reading" });
	const [view, setView] = useState<TimelineView>(FRESH);
	// Null until read, so a view that needs it is not given up on meanwhile.
	const [tree, setTree] = useState<TreeNode[] | null>(null);
	const colours = useMemo(() => coloursOf(tree ?? []), [tree]);
	const colourOf = (subject: string) =>
		swatchVar(colours.get(subject) ?? automatic(subject));
	const screenplay = useFormat() === "screenplay";
	const [reread, setReread] = useState(0);
	const [dragging, setDragging] = useState<Dragged | null>(null);
	const [over, setOver] = useState<{ gap: number; left: number } | null>(
		null,
	);
	const [trouble, setTrouble] = useState<string | null>(null);
	const [naming, setNaming] = useState<Naming | null>(null);
	const [nameBusy, setNameBusy] = useState(false);
	const [nameError, setNameError] = useState<string | null>(null);
	const [menuFor, setMenuFor] = useState<Marker | null>(null);
	const [tinting, setTinting] = useState<Tinting | null>(null);
	const [card, setCard] = useState<Opened | null>(null);
	const pointer = useRightClick();
	const grid = useRef<HTMLDivElement>(null);
	// Where the blocks stood when a drag came down, until the new order is in.
	const dropped = useRef<Spots | null>(null);

	useLayoutEffect(() => {
		if (dropped.current !== null && read.kind === "ready") {
			settle(grid.current, dropped.current, {
				slide: 220,
				easing: "--ease-in-out",
			});
			dropped.current = null;
		}
	}, [read]);

	useEffect(() => {
		let gone = false;
		// The chosen colours live on the tree. Without it the rows fall back
		// to their automatic colours, which is no reason to fail the timeline.
		void documentTree(root)
			.then((read) => {
				if (!gone) {
					setTree(read);
				}
			})
			.catch(() => undefined);
		invoke<Laid>("timeline", { root, folder: folder.id })
			.then((laid) => {
				if (!gone) {
					setRead({ kind: "ready", laid });
				}
			})
			.catch((error: unknown) => {
				if (!gone) {
					setRead({
						kind: "failed",
						message: failure(error).message,
					});
				}
			});
		return () => {
			gone = true;
		};
	}, [root, folder.id, changed, reread]);

	// A store that cannot be read leaves the timeline as it first opens.
	useEffect(() => {
		let gone = false;
		invoke<TimelineView>("read_timeline_view", { root })
			.then((stored) => {
				if (!gone) {
					setView(stored);
				}
			})
			.catch(() => undefined);
		return () => {
			gone = true;
		};
	}, [root]);

	function change(next: TimelineView) {
		setView(next);
		void invoke("write_timeline_view", { root, view: next }).catch(
			() => undefined,
		);
	}

	// On the window, so a menu open over the timeline, listening on the
	// document, takes its own Escape first.
	useEffect(() => {
		function escape(event: KeyboardEvent) {
			if (event.key === "Escape" && !event.defaultPrevented) {
				onBack();
			}
		}
		window.addEventListener("keydown", escape);
		return () => window.removeEventListener("keydown", escape);
	}, [onBack]);

	const { corpus, documents } = useCorpus({
		root,
		moved: changed,
		live,
		wanted: true,
	});

	const children = useMemo(
		() => (tree === null ? null : childrenOf(tree, folder.id)),
		[tree, folder.id],
	);
	const shown: Rows = view.rows;
	const side = SIDES[shown];
	const none = side.none;
	const chapters = shown === "scenes";
	const byPart = !screenplay && hasParts(children ?? []);
	const levels: { level: SceneLevel; label: string }[] = [
		{ level: "row", label: "One row" },
		...(byPart ? [{ level: "part" as const, label: "By part" }] : []),
		{ level: "chapter", label: screenplay ? "By act" : "By chapter" },
	];
	const level = view.level === "part" && !byPart ? "chapter" : view.level;
	const hidden = view[side.hidden];
	const scenes = read.kind === "ready" ? read.laid.scenes : [];
	const markers = read.kind === "ready" ? read.laid.markers : [];
	const placed = read.kind === "ready" ? read.laid.placed : {};
	const order = useMemo(() => scenes.map((scene) => scene.id), [scenes]);
	const stretches = useMemo(
		() => stretchesOf(markers, order),
		[markers, order],
	);
	const subjects = useMemo(
		() =>
			side.section === null ? [] : subjectsOf(documents, side.section),
		[documents, side.section],
	);
	const rows = useMemo((): Drawn[] => {
		if (side.section === null) {
			return levelOf(
				chaptersOf(children ?? [], order, screenplay, new Set(hidden)),
				level,
			).map((row) => ({
				key: row.id ?? "",
				label:
					row.id === null
						? none
						: row.id === ""
							? side.label
							: row.label,
				scenes: row.scenes,
				subject: null,
				none: row.id === null,
				depth: row.depth,
				heading: row.heading,
			}));
		}
		return rowsOf(
			order,
			documents,
			side.section,
			screenplay,
			new Set(hidden),
		).map((row) => ({
			key: row.subject?.id ?? "",
			label: row.subject?.title ?? side.none,
			scenes: row.scenes,
			subject: row.subject?.id ?? null,
			none: row.subject === null,
		}));
	}, [level, children, order, hidden, none, side, documents, screenplay]);
	/** What the Show menu lists: every row that could be shown, hidden or not. */
	const choices = useMemo(
		() =>
			chapters
				? chaptersOf(children ?? [], order, screenplay).flatMap(
						(row) =>
							row.id === null
								? []
								: [
										{
											id: row.id,
											label: row.label,
											depth: row.depth,
										},
									],
					)
				: subjects.map((subject) => ({
						id: subject.id,
						label: subject.title,
						depth: 0,
					})),
		[chapters, children, order, screenplay, subjects],
	);

	/**
	 * The columns as drawn, measured off the column numbers: where the first
	 * starts, how far apart they are, and how far into the grid a gap sits.
	 */
	function measure() {
		const box = grid.current;
		const first = box?.querySelector<HTMLElement>(".timeline__tick");
		if (!box || !first) {
			return null;
		}
		const space = parseFloat(getComputedStyle(box).columnGap) || 0;
		const pitch = first.offsetWidth + space;
		const start = first.getBoundingClientRect().left;
		const offset = start - box.getBoundingClientRect().left - space / 2;
		return { start, pitch, line: (gap: number) => offset + gap * pitch };
	}

	/** The gap the drag would come down in, and the command that puts it there. */
	function aimed(event: DragEvent) {
		const at = measure();
		if (at === null || dragging === null || read.kind !== "ready") {
			return null;
		}
		const x = event.clientX - at.start;
		const landing = ((): { gap: number; call: Call } | null => {
			if (dragging.kind === "scene") {
				const drop = dropAt(x, at.pitch, order, placed, dragging.id);
				return drop === null
					? null
					: { gap: drop.gap, call: placing(dragging.id, drop) };
			}
			const gap = gapAt(x, at.pitch, order.length);
			const before = markerAt(gap, order, stretches);
			return before === null
				? null
				: { gap, call: ["move_marker", { id: dragging.id, before }] };
		})();
		return landing === null
			? null
			: { ...landing, left: at.line(landing.gap) };
	}

	function run([command, args]: Call) {
		invoke(command, { root, ...args })
			.then(() => setReread((count) => count + 1))
			.catch((error: unknown) => {
				dropped.current = null;
				setTrouble(failure(error).message);
			});
	}

	function recolour(id: string, colour: Swatch | null) {
		setTrouble(null);
		setDocumentColour(root, id, colour)
			.then(onChanged)
			.catch((error: unknown) => setTrouble(failure(error).message));
	}

	function startDrag(event: DragEvent, what: Dragged) {
		event.dataTransfer.effectAllowed = "move";
		// A drag with nothing on the transfer does not start in some browsers.
		event.dataTransfer.setData("text/plain", what.id);
		setTrouble(null);
		setDragging(what);
	}

	/** Opens the name field on the gap nearest a click on the column numbers. */
	function aimName(event: ReactMouseEvent) {
		const at = measure();
		if (at !== null) {
			nameAt(gapAt(event.clientX - at.start, at.pitch, order.length));
		}
	}

	function nameAt(gap: number) {
		if (markerAt(gap, order, stretches) !== null) {
			setNameError(null);
			setNaming({ kind: "new", gap });
		}
	}

	/** The command that puts a scene where `drop` says. */
	function placing(id: string, { place, before, release, next }: Drop): Call {
		return ["place_scene", { id, place, before, release, next }];
	}

	/** The command that moves a scene one step, or null at an end. */
	function sceneStep(id: string, step: -1 | 1): Call | null {
		const drop = stepped(order, placed, id, step);
		return drop === null ? null : placing(id, drop);
	}

	function markerStep(id: string, step: -1 | 1): Call | null {
		const stretch = stretches.find((each) => each.marker.id === id);
		const before =
			stretch === undefined
				? null
				: markerStepped(stretch, step, order, stretches);
		return before === null ? null : ["move_marker", { id, before }];
	}

	function move(call: Call | null) {
		if (call !== null) {
			setTrouble(null);
			run(call);
		}
	}

	function submitName(name: string) {
		if (naming === null) {
			return;
		}
		setNameBusy(true);
		const saved =
			naming.kind === "new"
				? invoke("add_marker", {
						root,
						name,
						before: order[naming.gap],
					})
				: invoke("rename_marker", { root, id: naming.marker.id, name });
		saved
			.then(() => {
				setNaming(null);
				setReread((count) => count + 1);
			})
			.catch((error: unknown) => setNameError(failure(error).message))
			.finally(() => setNameBusy(false));
	}

	function nameField(initial: string) {
		return (
			<NameField
				label="Marker name"
				placeholder="Three years later"
				initial={initial}
				busy={nameBusy}
				working="Saving…"
				error={nameError}
				onSubmit={submitName}
				onCancel={() => setNaming(null)}
			/>
		);
	}

	function stop() {
		setDragging(null);
		setOver(null);
	}

	function hover(event: DragEvent) {
		const at = aimed(event);
		if (at === null) {
			setOver(null);
			return;
		}
		// Only a prevented dragover makes the grid a drop target.
		event.preventDefault();
		event.dataTransfer.dropEffect = "move";
		setOver((current) =>
			current?.gap === at.gap ? current : { gap: at.gap, left: at.left },
		);
	}

	function drop(event: DragEvent) {
		event.preventDefault();
		const at = aimed(event);
		stop();
		if (at !== null) {
			// Only a drop settles; Alt and an arrow move a block at once.
			dropped.current = spots(grid.current);
			run(at.call);
		}
	}

	function toggle(id: string) {
		change({
			...view,
			[side.hidden]: hidden.includes(id)
				? hidden.filter((each) => each !== id)
				: [...hidden, id],
		});
	}

	/** A scene's block in one row. Alt and an arrow move it a step. */
	function block(scene: DocumentSummary, row: string) {
		// Where rows are not people or places, a block shows its scene's own
		// colour, and grey until it has one.
		const own = side.section === null ? colours.get(scene.id) : undefined;
		return (
			<button
				type="button"
				className="timeline__block"
				style={own === undefined ? undefined : tinted(swatchVar(own))}
				data-none={
					side.section === null && own === undefined ? "" : undefined
				}
				data-settle={`${row}/${scene.id}`}
				title={scene.title}
				aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
				onKeyDown={(event) => {
					const step = STEPS[event.key];
					if (event.altKey && step !== undefined) {
						event.preventDefault();
						move(sceneStep(scene.id, step));
					}
				}}
				onClick={(event) => {
					const box = event.currentTarget.getBoundingClientRect();
					setCard({
						scene,
						at: { x: box.left, y: box.bottom + 4 },
						from: event.currentTarget,
					});
				}}
				draggable
				data-dragging={dragging?.id === scene.id ? "" : undefined}
				onDragStart={(event) =>
					startDrag(event, { kind: "scene", id: scene.id })
				}
				onDragEnd={stop}
			>
				<span className="timeline__block-title">{scene.title}</span>
				<span className="timeline__block-count">
					{counted(scene.words, null, scene.pages)}
				</span>
			</button>
		);
	}

	const drawn =
		read.kind === "ready" && corpus.kind === "ready" && scenes.length > 0;
	const hint = !drawn
		? ""
		: naming !== null
			? HINTS.naming
			: dragging !== null
				? HINTS.drag
				: card !== null
					? HINTS.card
					: HINTS.rest;
	const who: Who[] =
		card === null || side.section === null
			? []
			: rows.flatMap((row) =>
					row.scenes.has(card.scene.id)
						? [
								{
									key: row.key,
									name: row.label,
									colour:
										row.subject === null
											? null
											: colourOf(row.subject),
								},
							]
						: [],
				);

	return (
		<section className="timeline" aria-label={`Timeline of ${folder.name}`}>
			<header className="timeline__head">
				<div>
					{trouble === null ? (
						<p className="timeline__of">Timeline</p>
					) : (
						<p
							className="timeline__of timeline__trouble"
							role="alert"
						>
							{trouble}
						</p>
					)}
					<h1 className="timeline__title">{folder.name}</h1>
				</div>
				<div className="timeline__controls">
					<div
						className="versions__scope timeline__switch"
						role="group"
						aria-label="Rows"
						style={{ "--options": ROWS.length } as CSSProperties}
					>
						{ROWS.map((rows) => (
							<button
								key={rows}
								type="button"
								className="versions__scope-button"
								aria-pressed={shown === rows}
								onClick={() => change({ ...view, rows })}
							>
								{SIDES[rows].label}
							</button>
						))}
					</div>
					{chapters && (
						<div
							className="versions__scope timeline__switch"
							role="group"
							aria-label="Level"
							style={
								{ "--options": levels.length } as CSSProperties
							}
						>
							{levels.map((choice) => (
								<button
									key={choice.level}
									type="button"
									className="versions__scope-button"
									aria-pressed={level === choice.level}
									onClick={() =>
										change({ ...view, level: choice.level })
									}
								>
									{choice.label}
								</button>
							))}
						</div>
					)}
					<Menu
						label={`Which ${side.label.toLowerCase()} show`}
						text="Show"
						icon="chevron-down"
						trailing
						wrapper="timeline__menu"
						className="timeline__show"
						disabled={choices.length === 0}
						title={
							choices.length === 0
								? !chapters
									? `This project has no ${side.label.toLowerCase()} pages`
									: `This book has no ${screenplay ? "acts" : "chapters"}`
								: undefined
						}
					>
						{() =>
							choices.map((choice) => (
								<MenuItem
									key={choice.id}
									ticks
									depth={choice.depth}
									checked={!hidden.includes(choice.id)}
									onSelect={() => toggle(choice.id)}
								>
									<span className="menu__tick">
										{!hidden.includes(choice.id) && (
											<Icon name="check" />
										)}
									</span>
									{choice.label}
								</MenuItem>
							))
						}
					</Menu>
				</div>
			</header>
			<p className="timeline__hint">{hint}</p>
			{read.kind === "failed" ? (
				<p className="timeline__note" role="alert">
					{read.message}
				</p>
			) : corpus.kind === "failed" ? (
				<p className="timeline__note" role="alert">
					{corpus.message}
				</p>
			) : read.kind === "reading" || corpus.kind !== "ready" ? (
				<p className="timeline__note">Reading the scenes…</p>
			) : scenes.length === 0 ? (
				<p className="timeline__note">No scenes here yet.</p>
			) : (
				<div className="timeline__scroll">
					<div
						ref={grid}
						className="timeline__grid"
						style={{
							gridTemplateColumns: `var(--timeline-label) repeat(${scenes.length}, var(--timeline-block))`,
						}}
						onDragOver={hover}
						onDragLeave={(event) => {
							if (
								!event.currentTarget.contains(
									event.relatedTarget as Node | null,
								)
							) {
								setOver(null);
							}
						}}
						onDrop={drop}
					>
						{over !== null && (
							<span
								className="timeline__drop"
								style={{
									transform: `translateX(${over.left}px)`,
								}}
							/>
						)}
						<span className="timeline__corner" />
						<div
							className="timeline__strip"
							style={{
								gridTemplateColumns: `repeat(${scenes.length}, var(--timeline-block))`,
							}}
						>
							{stretches.map(({ marker, from, to }, index) => {
								const span = `${from + 1} / ${to + 1}`;
								return naming?.kind === "rename" &&
									naming.marker.id === marker.id ? (
									<div
										key={marker.id}
										className="timeline__naming"
										style={{ gridColumn: span }}
									>
										{nameField(marker.name)}
									</div>
								) : (
									<span
										key={marker.id}
										className="timeline__marker"
										style={{
											...tinted(
												`var(--block-${hue(index)})`,
											),
											gridColumn: span,
										}}
										title={marker.name}
										tabIndex={0}
										draggable
										data-dragging={
											dragging?.id === marker.id
												? ""
												: undefined
										}
										onDragStart={(event) =>
											startDrag(event, {
												kind: "marker",
												id: marker.id,
											})
										}
										onDragEnd={stop}
										onContextMenu={(event) => {
											setMenuFor(marker);
											pointer.open(event);
										}}
									>
										{marker.name}
									</span>
								);
							})}
							{naming?.kind === "new" && (
								<div
									className="timeline__naming"
									style={{
										gridColumn: `${naming.gap + 1} / span ${Math.min(2, scenes.length - naming.gap)}`,
									}}
								>
									{nameField("")}
								</div>
							)}
						</div>
						<span className="timeline__corner" />
						{scenes.map((scene, at) => (
							<span
								key={scene.id}
								className="timeline__tick"
								title={scene.title}
								onClick={aimName}
							>
								{at + 1}
								{at > 0 &&
									markerAt(at, order, stretches) !== null && (
										<button
											type="button"
											className="timeline__add"
											aria-label={`Add a marker before ${scene.title}`}
											onClick={(event) => {
												event.stopPropagation();
												nameAt(at);
											}}
										>
											<Icon name="plus" />
										</button>
									)}
							</span>
						))}
						{rows.map((row) => (
							<div
								key={row.key}
								className="timeline__row"
								style={
									row.subject === null
										? undefined
										: tinted(colourOf(row.subject))
								}
								data-none={row.none ? "" : undefined}
								data-heading={row.heading ? "" : undefined}
								data-depth={row.depth || undefined}
							>
								{row.subject === null ? (
									<span className="timeline__label">
										<i className="timeline__swatch" />
										<span>{row.label}</span>
									</span>
								) : (
									<button
										type="button"
										className="timeline__label"
										aria-haspopup="menu"
										onClick={(event) => {
											const subject = row.subject;
											if (subject === null) {
												return;
											}
											setTinting({
												at: pointOf(event),
												id: subject,
												name: row.label,
												without: "Automatic",
											});
										}}
									>
										<i className="timeline__swatch" />
										<span>{row.label}</span>
									</button>
								)}
								{scenes.map((scene) => (
									<div
										key={scene.id}
										className="timeline__lane"
									>
										{row.scenes.has(scene.id) &&
											block(scene, row.key)}
									</div>
								))}
							</div>
						))}
					</div>
				</div>
			)}
			<PointerMenu
				at={pointer.at}
				label={`Marker ${menuFor?.name ?? ""}`}
				onClose={pointer.close}
			>
				{(close) =>
					menuFor !== null && (
						<>
							<MenuItem
								onSelect={() => {
									close();
									setNameError(null);
									setNaming({
										kind: "rename",
										marker: menuFor,
									});
								}}
							>
								Rename
							</MenuItem>
							<MenuItem
								disabled={markerStep(menuFor.id, -1) === null}
								onSelect={() => {
									close();
									move(markerStep(menuFor.id, -1));
								}}
							>
								Move earlier
							</MenuItem>
							<MenuItem
								disabled={markerStep(menuFor.id, 1) === null}
								onSelect={() => {
									close();
									move(markerStep(menuFor.id, 1));
								}}
							>
								Move later
							</MenuItem>
							<MenuItem
								danger
								onSelect={() => {
									close();
									run(["delete_marker", { id: menuFor.id }]);
								}}
							>
								Delete
							</MenuItem>
						</>
					)
				}
			</PointerMenu>
			<PointerMenu
				at={tinting?.at ?? null}
				label={`Colour of ${tinting?.name ?? ""}`}
				onClose={() => setTinting(null)}
			>
				{(close) =>
					tinting !== null && (
						<ColourPicker
							of={tinting.name}
							current={colours.get(tinting.id) ?? null}
							without={tinting.without}
							onChoose={(colour) => {
								close();
								recolour(tinting.id, colour);
							}}
						/>
					)
				}
			</PointerMenu>
			{card !== null && (
				<SceneCard
					key={card.scene.id}
					opened={card}
					who={who}
					earlier={sceneStep(card.scene.id, -1)}
					later={sceneStep(card.scene.id, 1)}
					onMove={move}
					onOpen={() => onOpen(card.scene)}
					onColour={(at) => {
						setCard(null);
						setTinting({
							at,
							id: card.scene.id,
							name: card.scene.title,
							without: "None",
						});
					}}
					onClose={() => setCard(null)}
				/>
			)}
		</section>
	);
}

/**
 * What the overview's card says about a scene, over the timeline: the rows it
 * sits in, its synopsis or opening, its tags and its count, with a step either
 * way and Open to go to it.
 */
function SceneCard({
	opened: { scene, at, from },
	who,
	earlier,
	later,
	onMove,
	onOpen,
	onColour,
	onClose,
}: {
	opened: Opened;
	who: Who[];
	earlier: Call | null;
	later: Call | null;
	onMove: (call: Call | null) => void;
	onOpen: () => void;
	/** Opens the scene's colour menu under the point given. */
	onColour: (at: Point) => void;
	onClose: () => void;
}) {
	const box = useRef<HTMLDivElement>(null);
	const tags = list(parse(scene.front), "tags");

	// Focus goes back to the block, unless a click away already put it elsewhere.
	function close() {
		if (box.current?.contains(document.activeElement)) {
			from.focus();
		}
		onClose();
	}

	useDismissal(true, box, close);

	// Placed before it is painted, so it never shows past the window's edge.
	useLayoutEffect(() => {
		const card = box.current;
		if (card === null) {
			return;
		}
		const spot = inward(
			at,
			{ width: card.offsetWidth, height: card.offsetHeight },
			{ width: window.innerWidth, height: window.innerHeight },
		);
		card.style.left = `${spot.x}px`;
		card.style.top = `${spot.y}px`;
	}, [at]);

	// On the body, as a right-click menu is, so nothing around the timeline
	// becomes what `fixed` is measured against.
	return createPortal(
		<div
			ref={box}
			className="timeline__card"
			role="dialog"
			aria-label={scene.title}
		>
			{who.length > 0 && (
				<ul className="timeline__who" aria-label="Rows">
					{who.map((row) => (
						<li
							key={row.key}
							style={
								row.colour === null
									? undefined
									: tinted(row.colour)
							}
							data-none={row.colour === null ? "" : undefined}
						>
							<i className="timeline__swatch" />
							{row.name}
						</li>
					))}
				</ul>
			)}
			<span className="card__title">{scene.title}</span>
			<span className="card__excerpt">
				{previewed(scene.front, scene.excerpt)}
			</span>
			{tags.length > 0 && (
				<ul className="timeline__tags" aria-label="Tags">
					{tags.map((tag) => (
						<li key={tag} className="timeline__tag">
							{tag}
						</li>
					))}
				</ul>
			)}
			<div className="timeline__moves">
				<button
					type="button"
					className="timeline__move"
					title="Alt ←"
					disabled={earlier === null}
					onClick={() => onMove(earlier)}
				>
					← Move earlier
				</button>
				<button
					type="button"
					className="timeline__move"
					title="Alt →"
					disabled={later === null}
					onClick={() => onMove(later)}
				>
					Move later →
				</button>
			</div>
			<div className="timeline__card-foot">
				<span className="card__meta">
					{counted(scene.words, scene.target, scene.pages)}
				</span>
				<button
					type="button"
					className="timeline__move"
					onClick={(event) => onColour(pointOf(event))}
				>
					Colour…
				</button>
				<button
					type="button"
					className="timeline__open"
					autoFocus
					onClick={onOpen}
				>
					Open
				</button>
			</div>
		</div>,
		document.body,
	);
}
