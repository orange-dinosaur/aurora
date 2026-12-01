import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { EditorState, EditorThemeClasses } from "lexical";
import { documentPlaceholder, MANUSCRIPT } from "./kinds";
import { useFormat } from "./projectFormat";
import {
	$fromFountain,
	$toFountain,
	registerScript,
	SCRIPT_NODES,
	type Missing,
} from "./screenplay";
import type { TakeView } from "./bindings/TakeView";
import type { ScriptNames } from "./subjects";
import { band } from "./cards";
import { failure } from "./errors";
import Icon from "./Icon";
import type { Preferences } from "./types";
import {
	useCallback,
	useEffect,
	useRef,
	useState,
	type CSSProperties,
} from "react";
import {
	$fromMarkdown,
	$toMarkdown,
	EDITOR_NODES,
	MARKDOWN_TRANSFORMERS,
} from "./markdown";
import { useFields, type FieldsHandle } from "./fields";
import type { Seed } from "./lib/find";
import { FIND, shortcutLabel, TOOLBAR } from "./formatting";
import Find from "./Find";
import Focus from "./Focus";
import Links from "./Links";
import { useOutline, type OutlineHandle } from "./lib/outline";
import Shortcuts from "./Shortcuts";
import SlashMenu, { CueMenu } from "./SlashMenu";
import ScriptSubjects from "./ScriptSubjects";
import { split } from "./frontmatter";
import { baseline } from "./lib/compare";
import Marks from "./Marks";
import TakeStrip, { type MarksHandle } from "./TakeStrip";
import Target, { type Aim } from "./Target";
import Toolbar from "./Toolbar";
import Typewriter from "./Typewriter";
import Typography from "./Typography";
import Whereabouts from "./Whereabouts";
import type { Caret } from "./bindings/Caret";
import type { Place } from "./workspace";
import { characters, charactersWithoutSpaces, prose, words } from "./words";
import TitleField from "./TitleField";

// Lexical puts these class names on the elements it renders; App.css styles
// them. Bold and italic are left out because they come out as <strong> and
// <em>, but a strikethrough or an underline has no tag of its own and would be
// invisible without a class.
const THEME: EditorThemeClasses = {
	paragraph: "editor__paragraph",
	heading: {
		h1: "editor__heading editor__heading--1",
		h2: "editor__heading editor__heading--2",
		h3: "editor__heading editor__heading--3",
		h4: "editor__heading editor__heading--4",
		h5: "editor__heading editor__heading--5",
		h6: "editor__heading editor__heading--6",
	},
	quote: "editor__quote",
	list: {
		ul: "editor__list",
		ol: "editor__list",
		listitem: "editor__item",
		nested: { listitem: "editor__item--nested" },
	},
	code: "editor__code-block",
	hr: "editor__rule",
	link: "editor__link",
	text: {
		code: "editor__code",
		highlight: "editor__mark",
		strikethrough: "editor__struck",
		underline: "editor__underlined",
		underlineStrikethrough: "editor__underlined editor__struck",
	},
};

/**
 * Hands the open document's fields to whatever is showing them, since the panel
 * that does sits beside the editor rather than inside it and cannot reach the
 * composer's context from there. Only the editor whose tab is showing reports:
 * every open document stays mounted, and they would otherwise all answer.
 */
function Fields({
	onFields,
}: {
	onFields: (fields: FieldsHandle | null) => void;
}) {
	const fields = useFields();

	useEffect(() => onFields(fields), [fields, onFields]);
	useEffect(() => () => onFields(null), [onFields]);

	return null;
}

/** The headings, sent the same way and for the same reason as the fields. */
function OutlineReporter({
	onOutline,
}: {
	onOutline: (outline: OutlineHandle | null) => void;
}) {
	const outline = useOutline();

	useEffect(() => onOutline(outline), [outline, onOutline]);
	useEffect(() => () => onOutline(null), [onOutline]);

	return null;
}

/** Keeps each line of a script at the block its text makes it. */
function Script() {
	const [editor] = useLexicalComposerContext();
	useEffect(() => registerScript(editor), [editor]);
	return null;
}

function counted(text: string) {
	const body = prose(text);
	return {
		words: words(body),
		characters: characters(body),
		tight: charactersWithoutSpaces(body),
	};
}

/** The rest of the status line. The words are `Target`'s to report. */
function tallied(counts: ReturnType<typeof counted>): string {
	const characters =
		counts.characters === 1
			? "1 character"
			: `${counts.characters.toLocaleString()} characters`;
	return ` · ${characters} · ${counts.tight.toLocaleString()} without spaces`;
}

/** A page of marks: the text as it stood and the take it is against. */
type Marking = { take: string | null; live: string; prose: string };

type Props = {
	title: string;
	/** The folders it sits in, from its section down, drawn above the title. */
	trail: string[];
	text: string;
	/** Whether this is the tab being looked at, and so the one that reports. */
	active: boolean;
	/** Bumped when a split key brings this side to the front by keyboard. */
	summoned: number;
	/** Bumped when Find is asked for while the caret is outside the text. */
	findAsked: number;
	dirty: boolean;
	saving: boolean;
	missing: boolean;
	error: string | null;
	target: number | null;
	/**
	 * Its pages in a screenplay, as of the last tree read, which is what the
	 * target is in there. Null everywhere else.
	 */
	pages: number | null;
	/** A hit clicked in search, which opens Find on that word. */
	seed: Seed | null;
	/** Null when the list could not be read. */
	takes: TakeView[] | null;
	merging: boolean;
	preferences: Preferences;
	onChooseTake: (take: string) => Promise<unknown>;
	onTry: () => Promise<void>;
	/** Absent when the document cannot be renamed now. */
	onRename?: (name: string) => Promise<unknown>;
	onRenameTake: (take: string, name: string) => Promise<unknown>;
	onDeleteTake: (take: string) => Promise<unknown>;
	onTakeText: (take: string) => Promise<string>;
	onChange: (text: string) => void;
	/** How many words a change added, or took away when it is negative. */
	onWrote: (delta: number) => void;
	onFields: (fields: FieldsHandle | null) => void;
	onOutline: (outline: OutlineHandle | null) => void;
	onMarks: (marks: MarksHandle | null) => void;
	onRestore: () => void;
	/** The file was written by something else since this tab read it. */
	changed: boolean;
	onReload: () => void;
	onKeepMine: () => void;
	onPreferences: (next: Preferences) => void;
	onTarget: Aim;
	/** Where the writer left this document last time, if anywhere. */
	place: Place | null;
	/** Where the caret and page are now, whenever either moves. */
	onPlace: (place: Place) => void;
	/** The characters and locations a script's slash menu offers. */
	cast: { names: ScriptNames; ask: () => void };
	/** A cue or heading Ctrl+clicked in a script, as its text reads. */
	onFollow: (section: Missing["section"], line: string) => void;
	/** Makes the page a script's cue or heading names but has none. */
	onAdd: (missing: Missing) => Promise<void>;
};

export default function Editor({
	title,
	trail,
	text,
	active,
	summoned,
	findAsked,
	dirty,
	saving,
	missing,
	error,
	target,
	pages,
	seed,
	takes,
	merging,
	preferences,
	onChooseTake,
	onTry,
	onRename,
	onRenameTake,
	onDeleteTake,
	onTakeText,
	onChange,
	onWrote,
	onFields,
	onOutline,
	onMarks,
	onRestore,
	changed,
	onReload,
	onKeepMine,
	onPreferences,
	onTarget,
	place,
	onPlace,
	cast,
	onFollow,
	onAdd,
}: Props) {
	// Held here and handed up whole, because the caret and the scroll move
	// separately. Through a ref so the handlers below need not change with
	// `Project`'s callbacks.
	const scroller = useRef<HTMLDivElement>(null);
	const here = useRef<Place>(place ?? { caret: null, scroll: 0 });
	const tell = useRef(onPlace);
	useEffect(() => {
		tell.current = onPlace;
	});
	const onCaret = useCallback((caret: Caret | null) => {
		here.current = { ...here.current, caret };
		tell.current(here.current);
	}, []);
	const toggle = useCallback(
		() => onPreferences({ ...preferences, toolbar: !preferences.toolbar }),
		[preferences, onPreferences],
	);
	const leaveFocus = useCallback(
		() => onPreferences({ ...preferences, focus: false }),
		[preferences, onPreferences],
	);
	// The headings live in the Synopsis panel, so the shortcut brings it round
	// to them.
	const showing =
		preferences.rightSidebar && preferences.rightSidebarTab === "synopsis";
	const outline = useCallback(
		() =>
			onPreferences({
				...preferences,
				rightSidebar: !showing,
				rightSidebarTab: "synopsis",
			}),
		[preferences, showing, onPreferences],
	);
	// A take refused goes in the status line, which has room whatever it says.
	const [refused, setRefused] = useState<string | null>(null);
	const attempt = (task: () => Promise<unknown>) => {
		setRefused(null);
		task().catch((failed: unknown) => setRefused(failure(failed).message));
	};
	const wrong = error ?? refused;
	const note = wrong ?? (saving ? "Saving…" : dirty ? "Unsaved" : "Saved");
	const latest = useRef(text);
	const [marks, setMarks] = useState<Marking | null>(null);
	const marking = marks !== null && !preferences.focus;
	// Counts the asks, so a comparison that is still reading when the writer
	// closes the page or asks for another does not open over them.
	const asks = useRef(0);
	const unmark = () => {
		asks.current += 1;
		setMarks(null);
	};
	const compareWith = (take: string | null) =>
		attempt(async () => {
			asks.current += 1;
			const mine = asks.current;
			const live = latest.current;
			const against =
				take === null ? split(live).body : await onTakeText(take);
			if (mine === asks.current) {
				setMarks({ take, live, prose: against });
			}
		});
	// Handed up for the Synopsis panel. Only what it draws is watched, because
	// `Project` remakes the callbacks behind this on every render, and setting
	// the handle renders it again.
	const compared = marks?.take ?? null;
	useEffect(() => {
		if (!active || takes === null || takes.length === 0) {
			return;
		}

		onMarks({
			takes,
			marking,
			compared,
			onMarks: () => (marking ? unmark() : compareWith(baseline(takes))),
			onCompare: compareWith,
		});
		return () => onMarks(null);
	}, [active, takes, marking, compared, onMarks]);
	// Counted from the markdown the editor would save, less the front matter,
	// which is exactly what the Rust side counts when it summarises the file.
	// The three numbers are taken from one draft together, so they cannot
	// describe different text.
	const [tally, setTally] = useState(() => counted(text));
	// What the last change left behind, so the next one can report the words it
	// moved rather than the words the document holds. Seeding it from the
	// document is what keeps opening a tab from counting as writing.
	const was = useRef(tally.words);
	const [finding, setFinding] = useState(false);
	// Bumped rather than just set, so asking for find while the panel is
	// already open takes the caret back to the field instead of doing nothing.
	const [asked, setAsked] = useState(0);
	const [replacing, setReplacing] = useState(false);
	// Leaving the tab closes the panel, so it is not waiting when the writer
	// comes back.
	useEffect(() => {
		if (!active) {
			setFinding(false);
			setReplacing(false);
		}
	}, [active]);
	const find = useCallback(() => {
		setFinding(true);
		setAsked((times) => times + 1);
	}, []);
	// Only a new request opens it, not the count an editor mounts with.
	const findSeen = useRef(findAsked);
	useEffect(() => {
		if (findAsked === findSeen.current) {
			return;
		}
		findSeen.current = findAsked;
		if (findAsked > 0) {
			find();
		}
	}, [findAsked, find]);
	// The same panel, opened at the other end of the job.
	const replace = useCallback(() => {
		setFinding(true);
		setReplacing(true);
		setAsked((times) => times + 1);
	}, []);
	// A hit clicked in search opens the panel on that word. The seed is a new
	// object per click, so this answers a second click on the same hit as well
	// as the first, and it fires on mount for a document that search opened.
	useEffect(() => {
		if (seed === null) {
			return;
		}

		setFinding(true);
		setAsked((times) => times + 1);
	}, [seed]);

	// The editor rewrites the file's markdown as it loads it, so its words are
	// counted from that. Counted from the file, the first keystroke would move
	// the total by whatever the rewriting changed.
	useEffect(() => {
		if (settled.current !== null) {
			const next = counted(settled.current);
			setTally(next);
			was.current = next.words;
		}
	}, []);

	// A screenplay's scenes are Fountain, and nothing else in it is.
	const script = useFormat() === "screenplay" && trail[0] === MANUSCRIPT;
	const [$read, $write] = script
		? [$fromFountain, $toFountain]
		: [$fromMarkdown, $toMarkdown];
	const edited = useCallback(
		(state: EditorState) => {
			const markdown = state.read($write);
			latest.current = markdown;
			setRefused(null);
			const next = counted(markdown);
			setTally(next);
			// Moving the caret is a change like any other here, and it has
			// nothing to report.
			if (next.words !== was.current) {
				onWrote(next.words - was.current);
				was.current = next.words;
			}
			onChange(markdown);
		},
		[onChange, onWrote, $write],
	);
	const look = ["editor"];
	if (script) {
		look.push("editor--script");
	}
	if (preferences.focus) {
		look.push("editor--focus");
	}
	if (preferences.typewriter) {
		look.push("editor--typewriter");
	}

	// The editor owns its text from here on, so the document seeds it once and
	// is never pushed in again — doing that on every render would drag the
	// caret out from under whoever is typing.
	const settled = useRef<string | null>(null);
	const [config] = useState(() => ({
		namespace: "aurora",
		nodes: script ? [...EDITOR_NODES, ...SCRIPT_NODES] : EDITOR_NODES,
		theme: THEME,
		editorState: () => {
			$read(text);
			settled.current = $write();
		},
		onError: (failed: Error) => {
			throw failed;
		},
	}));

	return (
		<div
			className={look.join(" ")}
			// The page's own measurements, handed to the stylesheet. `ch` is
			// read against this element's font size, which is why the size is
			// set here and not further down.
			style={
				{
					"--measure": `${preferences.measure}ch`,
					"--font-size": `${preferences.fontSize}px`,
					"--line-height": `${preferences.lineHeight}`,
				} as CSSProperties
			}
		>
			<LexicalComposer initialConfig={config}>
				<div className="editor__view">
					{/* Outside the scroll, so Aa is in reach halfway down a
					    scene. Ahead of the page so Tab meets it first. */}
					<div className="editor__tools">
						{/* The only way to the panel that does not need the
						    caret to be in the text: Ctrl+F is the editor's own
						    key, so it cannot answer when the focus is
						    elsewhere. */}
						<button
							type="button"
							className="editor__toggle"
							aria-expanded={finding}
							aria-label="Find in this document"
							title={`Find (${shortcutLabel(FIND)})`}
							aria-keyshortcuts={shortcutLabel(FIND)}
							onClick={find}
						>
							<Icon name="search" />
						</button>
						{/* The one way back once the dock is gone, so it stays
						    off the dock. */}
						<button
							type="button"
							className="editor__toggle"
							aria-expanded={preferences.toolbar}
							aria-label="Dock"
							title={`Dock (${shortcutLabel(TOOLBAR)})`}
							aria-keyshortcuts={shortcutLabel(TOOLBAR)}
							onClick={toggle}
						>
							<Icon
								name={
									preferences.toolbar
										? "chevron-down"
										: "chevron-right"
								}
							/>
						</button>
						<Typography
							preferences={preferences}
							onPreferences={onPreferences}
						/>
					</div>
					<div
						className="editor__scroll"
						ref={scroller}
						onScroll={(event) => {
							here.current = {
								...here.current,
								scroll: event.currentTarget.scrollTop,
							};
							tell.current(here.current);
						}}
					>
						<div className="editor__column editor__page">
							<div className="editor__head">
								<div className="editor__name">
									{/* Where the document sits, above its name.
									    Always in the tree, so the title never
									    moves as the writer opens something filed
									    one level deeper. */}
									<p className="editor__where">
										{trail.join(" · ")}
									</p>
									<TitleField
										name={title}
										className="editor__title"
										placeholder={documentPlaceholder(
											trail[0],
										)}
										onRename={onRename}
									/>
								</div>
							</div>
							{takes === null && !preferences.focus && (
								<p className="takes" role="status">
									Takes could not be read
								</p>
							)}
							{takes !== null &&
								takes.length > 0 &&
								!preferences.focus && (
									<TakeStrip
										takes={takes}
										words={tally.words}
										merging={merging}
										onChoose={(take) => {
											unmark();
											attempt(() => onChooseTake(take));
										}}
										onTry={() => {
											unmark();
											attempt(onTry);
										}}
										onRename={onRenameTake}
										onDelete={(take) => {
											unmark();
											attempt(() => onDeleteTake(take));
										}}
									/>
								)}
							{marking && (
								<Marks
									live={marks.live}
									prose={marks.prose}
									onClose={unmark}
								/>
							)}
							{/* Hidden rather than unmounted, so the caret and
							    undo survive. */}
							<div className="editor__surface" hidden={marking}>
								<RichTextPlugin
									contentEditable={
										<ContentEditable
											className="editor__text"
											aria-label={title}
											aria-placeholder="Start writing…"
											placeholder={
												<p className="editor__placeholder">
													Start writing…
												</p>
											}
											spellCheck
										/>
									}
									ErrorBoundary={LexicalErrorBoundary}
								/>
								<HistoryPlugin />
								{/* The same transformer list the file is read
								    and written with, so what converts as you
								    type is exactly what survives a save. */}
								{script ? (
									<>
										<Script />
										<ScriptSubjects
											cast={cast}
											onFollow={onFollow}
											onAdd={onAdd}
										/>
									</>
								) : (
									<MarkdownShortcutPlugin
										transformers={MARKDOWN_TRANSFORMERS}
									/>
								)}
								<ListPlugin />
								{/* Keeps link nodes tidy as they are edited, as
								    well as answering for the toggle command. */}
								<LinkPlugin />
								<Links onFailed={setRefused} />
								{/* Moving the caret is not an edit, or every
								    click would mark the document unsaved. */}
								<OnChangePlugin
									ignoreSelectionChange
									onChange={edited}
								/>
								{active && <Fields onFields={onFields} />}
								{active && (
									<OutlineReporter onOutline={onOutline} />
								)}
								<Shortcuts
									script={script}
									onToolbar={toggle}
									onOutline={outline}
									onFind={find}
									onReplace={replace}
								/>
								<Focus
									on={preferences.focus}
									active={active}
									onLeave={leaveFocus}
								/>
								<Typewriter on={preferences.typewriter} />
								<SlashMenu cast={script ? cast : undefined} />
								{script && <CueMenu cast={cast} />}
								<Whereabouts
									place={place}
									active={active}
									summoned={summoned}
									scroller={scroller}
									onCaret={onCaret}
								/>
							</div>
						</div>
					</div>
					{/* Its buttons act on the text even with the surface hidden. */}
					{preferences.toolbar && (
						<Toolbar
							marking={marking}
							script={script}
							focus={preferences.focus}
							typewriter={preferences.typewriter}
							onFocus={() =>
								onPreferences({
									...preferences,
									focus: !preferences.focus,
								})
							}
							onTypewriter={() =>
								onPreferences({
									...preferences,
									typewriter: !preferences.typewriter,
								})
							}
						/>
					)}
					{/* Outside the scroll, so it stays put as the page moves
					    from one match to the next. */}
					{finding && (
						<Find
							asked={asked}
							active={active}
							seed={seed}
							replacing={replacing}
							onReplacing={setReplacing}
							onClose={() => {
								setFinding(false);
								setReplacing(false);
							}}
						/>
					)}
				</div>
			</LexicalComposer>
			<div className="editor__column editor__under">
				<div className="editor__foot">
					<p className="editor__count">
						<Target
							words={tally.words}
							pages={pages}
							target={target}
							onTarget={onTarget}
							merging={merging}
						/>
						{tallied(tally)}
					</p>
					<p
						className={
							wrong === null && !missing && !changed
								? "editor__status"
								: "editor__status editor__status--error"
						}
						role="status"
					>
						{missing ? (
							<>
								This document&rsquo;s file is no longer there.{" "}
								<button
									type="button"
									className="editor__restore"
									onClick={onRestore}
								>
									Write it back
								</button>
							</>
						) : changed ? (
							<>
								Changed outside Aurora{" "}
								<button
									type="button"
									className="editor__restore"
									onClick={onReload}
								>
									Reload
								</button>{" "}
								<button
									type="button"
									className="editor__restore"
									onClick={onKeepMine}
								>
									Keep mine
								</button>
							</>
						) : (
							note
						)}
					</p>
				</div>
				{/* The number above is the real report; this is only its shape,
				    and there is nothing to draw until a target is set. */}
				{target !== null && (
					<div
						className="editor__progress"
						data-band={band(tally.words / target)}
						style={
							{
								"--progress": `${Math.min(100, (tally.words / target) * 100)}%`,
							} as CSSProperties
						}
						role="progressbar"
						aria-label="Progress towards the word target"
						aria-valuenow={tally.words}
						aria-valuemin={0}
						aria-valuemax={target}
					/>
				)}
			</div>
		</div>
	);
}
