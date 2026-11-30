use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use uuid::Uuid;

use tauri::{AppHandle, Manager};

use crate::project::{Error, Result, store_path, write_json};

pub const STORE_VERSION: u32 = 11;

/// How the writer likes to write, which follows them into every project rather
/// than belonging to any one of them.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
// A field a store lacks takes its value from `Default` below, so a store
// written before the field existed still reads whole.
#[serde(default)]
pub struct Preferences {
	/// Whether the bar under the document title is showing.
	pub toolbar: bool,
	/// Whether everything but the paragraph being written is dimmed.
	pub focus: bool,
	/// Whether the line the caret is on is held in place and the page moves
	/// under it.
	pub typewriter: bool,
	/// Whether the list of documents is showing beside the writing.
	pub sidebar: bool,
	/// Whether the panel about the open document or folder is showing. Closed
	/// by default: it is the writing that should have the width.
	pub right_sidebar: bool,
	/// Which of that panel's tabs is showing.
	pub right_sidebar_tab: RightSidebarTab,
	pub versions_scope: VersionsScope,
	/// How wide the list of documents is, in pixels.
	pub sidebar_width: u32,
	/// How wide the panel about the open document is, in pixels. Wider than
	/// the left one because its tabs have to sit side by side.
	pub right_sidebar_width: u32,
	/// How much of a split the left side takes, in percent. One value for every
	/// project, like the sidebar widths.
	pub split_share: u32,
	/// Whether Aurora follows the desktop's light or dark setting, or is told
	/// which to use.
	pub theme: Theme,
	/// The face the manuscript is set in. The chrome is not affected.
	pub manuscript_font: ManuscriptFont,
	/// What the Sprint field starts on, or none for an empty field. A writer
	/// who sprints the same way every day then types nothing.
	pub default_sprint: Option<u32>,
	/// What that sprint counts.
	pub default_sprint_unit: SprintUnit,
	/// The target a new document is given, or none for a document that is not
	/// aiming at anything.
	pub default_target: Option<u32>,
	/// How long a silence has to run before it closes an automatic session,
	/// in minutes.
	pub idle_minutes: u32,
	/// Whether the titlebar shows the running session. On by default: it is
	/// the only place a session is visible with both sidebars hidden.
	pub session_clock: bool,
	/// Whether Aurora asks GitHub for a newer version when it starts. On by
	/// default: an update nobody hears about fixes nothing.
	pub check_for_updates: bool,
	/// Where new projects are created, or none while the writer has never been
	/// asked.
	pub projects_folder: Option<PathBuf>,
	/// The width of the column of text, in characters.
	pub measure: u32,
	/// In pixels.
	pub font_size: u32,
	/// A multiple of the font size, as CSS takes it.
	pub line_height: f32,
	/// Whether the shelf stands its books as covers or lists them in rows.
	pub shelf_view: ShelfView,
	/// Whether the binder shows word counts and target rings.
	pub binder_counts: bool,
}

/// The shelf's two ways of showing books.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum ShelfView {
	#[default]
	Covers,
	List,
}

/// What a sprint counts. The pair the Stats tab already offers, named here so
/// the preference and the control cannot drift apart.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
pub enum SprintUnit {
	#[default]
	Words,
	Minutes,
}

/// Whether the desktop decides how Aurora is lit, or the writer does.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Theme {
	#[default]
	System,
	Light,
	Dark,
}

/// The six faces the manuscript can be set in. Five are vendored; the sixth is
/// whatever the desktop calls its interface font.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum ManuscriptFont {
	#[default]
	Newsreader,
	Spectral,
	SourceSerif,
	PlexSans,
	PlexMono,
	System,
}

/// The things the panel beside the page can be showing.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
pub enum RightSidebarTab {
	/// Project-wide search, which used to be a tab of its own.
	Search,
	#[default]
	Synopsis,
	Info,
	Mentions,
	Stats,
	Versions,
}

/// Whether the Versions tab lists what changed since the last checkpoint, the
/// open document's versions, or all of them.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
pub enum VersionsScope {
	Changes,
	#[default]
	Document,
	Project,
}

impl Default for Preferences {
	fn default() -> Self {
		Self {
			toolbar: true,
			focus: false,
			typewriter: false,
			sidebar: true,
			right_sidebar: false,
			right_sidebar_tab: RightSidebarTab::Synopsis,
			versions_scope: VersionsScope::Document,
			sidebar_width: 248,
			right_sidebar_width: 300,
			split_share: 50,
			theme: Theme::System,
			manuscript_font: ManuscriptFont::Newsreader,
			default_sprint: None,
			default_sprint_unit: SprintUnit::Words,
			default_target: None,
			idle_minutes: 30,
			session_clock: true,
			check_for_updates: true,
			projects_folder: None,
			measure: 68,
			font_size: 16,
			line_height: 1.7,
			shelf_view: ShelfView::Covers,
			binder_counts: true,
		}
	}
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct RecentProject {
	pub name: String,
	pub root: PathBuf,
	#[serde(with = "time::serde::rfc3339")]
	#[ts(type = "string")]
	pub last_opened: OffsetDateTime,
}

/// Where the caret sat in a document: which paragraph, counting from zero, and
/// how many characters into it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Caret {
	pub paragraph: u32,
	pub offset: u32,
}

/// One open tab, by what it shows rather than by what it held: the document,
/// folder or subject is looked up again when the project reopens.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export)]
pub enum SavedTab {
	/// No caret for a document whose editor never took focus.
	Document {
		id: Uuid,
		caret: Option<Caret>,
		scroll: u32,
	},
	Folder {
		id: Uuid,
	},
	Book,
	Trash,
	/// Search is a panel now. Still read, so tabs left before the move are
	/// not lost with it; the window drops this one when the project reopens.
	Search,
	Tag {
		tag: String,
	},
	Subject {
		id: Uuid,
	},
}

/// The tabs a project was left with, in order, and which of them was in front.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Workspace {
	pub tabs: Vec<SavedTab>,
	/// An index into `tabs`, or `None` when no tab was open.
	pub active: Option<u32>,
	/// The other side of a split, `None` when there was no split. `active` is
	/// the current side. Absent from a workspace written before splits.
	#[serde(default)]
	pub beside: Option<Beside>,
}

/// What the timeline's rows are, and which subjects the writer took off it.
/// Hidden ids are kept per switch, so flipping to locations and back keeps
/// the characters the writer had hidden.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TimelineView {
	pub rows: TimelineRows,
	/// How the scenes view groups its scenes.
	pub level: SceneLevel,
	pub hidden_characters: Vec<Uuid>,
	pub hidden_locations: Vec<Uuid>,
	/// Parts, chapter folders, and documents that are a chapter on their own.
	pub hidden_chapters: Vec<Uuid>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum TimelineRows {
	#[default]
	Characters,
	Locations,
	/// The scenes, grouped at the view's level.
	Scenes,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum SceneLevel {
	/// One row with every scene once, in story order.
	#[default]
	Row,
	/// A row per part, which a screenplay never offers.
	Part,
	/// A row per chapter under its part's heading, or per act in a screenplay.
	Chapter,
}

/// A timeline view as stored, including the chapters and parts views it once
/// had, which now read as the scenes view grouped by chapter.
#[derive(Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct StoredView {
	rows: StoredRows,
	level: SceneLevel,
	hidden_characters: Vec<Uuid>,
	hidden_locations: Vec<Uuid>,
	hidden_chapters: Vec<Uuid>,
}

impl Default for StoredView {
	fn default() -> Self {
		let fresh = TimelineView::default();
		Self {
			rows: StoredRows::Now(fresh.rows),
			level: fresh.level,
			hidden_characters: fresh.hidden_characters,
			hidden_locations: fresh.hidden_locations,
			hidden_chapters: fresh.hidden_chapters,
		}
	}
}

#[derive(Deserialize)]
#[serde(untagged)]
enum StoredRows {
	Now(TimelineRows),
	Old(OldRows),
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum OldRows {
	#[serde(alias = "parts")]
	Chapters,
}

// Read through `StoredView` by hand: ts-rs warns on `serde(from)`.
impl<'de> Deserialize<'de> for TimelineView {
	fn deserialize<D: serde::Deserializer<'de>>(
		deserializer: D,
	) -> std::result::Result<Self, D::Error> {
		StoredView::deserialize(deserializer).map(Self::from)
	}
}

impl From<StoredView> for TimelineView {
	fn from(stored: StoredView) -> Self {
		let (rows, level) = match stored.rows {
			StoredRows::Now(rows) => (rows, stored.level),
			StoredRows::Old(OldRows::Chapters) => (TimelineRows::Scenes, SceneLevel::Chapter),
		};
		Self {
			rows,
			level,
			hidden_characters: stored.hidden_characters,
			hidden_locations: stored.hidden_locations,
			hidden_chapters: stored.hidden_chapters,
		}
	}
}

/// The tab on the side of a split the writer was not in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ts_rs::TS)]
#[ts(export)]
pub struct Beside {
	/// An index into the workspace's `tabs`.
	pub tab: u32,
	/// Whether this side is the left one.
	pub left: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Store {
	pub version: u32,
	/// The project to reopen on launch, which is not simply the newest in the
	/// list: closing a project clears this and leaves the list alone, and
	/// forgetting one has to clear it rather than let the next project inherit
	/// the marker.
	#[serde(default)]
	pub last: Option<PathBuf>,
	pub recent: Vec<RecentProject>,
	/// Absent from a store written before version 3, and defaulted rather than
	/// migrated: there is nothing in an older store to derive them from.
	#[serde(default)]
	pub preferences: Preferences,
	/// The folders the writer has left open in the sidebar, by the root of the
	/// project they belong to. Kept here rather than in the project's manifest
	/// because it is how one writer is looking at the project on one machine,
	/// not part of the story: a copy of the project carries the words, and this
	/// stays behind. An empty list means everything is shut; no entry means the
	/// writer has never touched the sidebar. Absent from a store written before
	/// version 5.
	#[serde(default)]
	pub expanded: BTreeMap<PathBuf, Vec<Uuid>>,
	/// The groups the writer has folded shut on a project's Book page. Shut
	/// rather than open, which is the other way round from `expanded`: a page
	/// nobody has touched has no entry at all, and every group there starts
	/// open.
	/// Absent from a store written before version 9.
	#[serde(default)]
	pub folded: BTreeMap<PathBuf, Vec<String>>,
	/// Projects the writer took off the shelf. A book in the projects folder
	/// would otherwise come straight back, since the shelf lists the folder.
	/// Opening one clears it. Absent from a store written before version 10.
	#[serde(default)]
	pub forgotten: Vec<PathBuf>,
	/// The tabs each project was left with, kept here for the same reason as
	/// `expanded`. Absent from a store written before version 10.
	#[serde(default)]
	pub workspace: BTreeMap<PathBuf, Workspace>,
	/// How each project's timeline was left. Its own entry rather than part of
	/// `workspace`, which is rewritten from the open tabs. Absent from a store
	/// written before version 11.
	#[serde(default)]
	pub timeline: BTreeMap<PathBuf, TimelineView>,
}

impl Default for Store {
	fn default() -> Self {
		Self {
			version: STORE_VERSION,
			last: None,
			recent: Vec::new(),
			preferences: Preferences::default(),
			expanded: BTreeMap::new(),
			folded: BTreeMap::new(),
			forgotten: Vec::new(),
			workspace: BTreeMap::new(),
			timeline: BTreeMap::new(),
		}
	}
}

impl Store {
	/// Moves a project to the front of the list, whether or not it was already
	/// there, and puts it back on the shelf if it had been forgotten.
	pub fn remember(&mut self, name: impl Into<String>, root: PathBuf, at: OffsetDateTime) {
		self.last = Some(root.clone());
		self.recent.retain(|project| project.root != root);
		self.forgotten.retain(|forgotten| forgotten != &root);
		self.recent.insert(
			0,
			RecentProject {
				name: name.into(),
				root,
				last_opened: at
					.replace_nanosecond(0)
					.expect("zero nanoseconds is always in range"),
			},
		);
	}

	/// What to reopen on launch, if anything.
	pub fn reopen(&self) -> Option<&RecentProject> {
		let root = self.last.as_ref()?;
		self.recent.iter().find(|project| &project.root == root)
	}

	/// The writer is done for now. The project stays in the list, so it is one
	/// click away, but Aurora starts on the welcome screen next time.
	pub fn close(&mut self) {
		self.last = None;
	}

	pub fn forget(&mut self, root: &Path) {
		self.recent.retain(|project| project.root != root);
		if self.last.as_deref() == Some(root) {
			self.last = None;
		}
		// A project Aurora has been told to forget leaves nothing behind, and
		// a folder it no longer knows about could not be opened again anyway.
		self.expanded.remove(root);
		self.folded.remove(root);
		self.workspace.remove(root);
		if !self.forgotten.iter().any(|forgotten| forgotten == root) {
			self.forgotten.push(root.to_path_buf());
		}
	}

	/// Drops what is kept about folders that `there` says are gone: the
	/// forgotten list, the open and folded groups and the tabs. The recent
	/// list is left for the shelf to filter. True when anything was dropped.
	pub fn prune(&mut self, there: impl Fn(&Path) -> bool) -> bool {
		let before =
			self.forgotten.len() + self.expanded.len() + self.folded.len() + self.workspace.len();
		self.forgotten.retain(|root| there(root));
		self.expanded.retain(|root, _| there(root));
		self.folded.retain(|root, _| there(root));
		self.workspace.retain(|root, _| there(root));
		before
			!= self.forgotten.len() + self.expanded.len() + self.folded.len() + self.workspace.len()
	}
}

/// Reads the store, treating both a missing and an unreadable file as empty.
/// The list is a convenience, so a damaged one must not stop Aurora starting,
/// but the file is moved aside rather than saved over.
pub fn load(path: &Path) -> Result<Store> {
	let bytes = match fs::read(path) {
		Ok(bytes) => bytes,
		Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Store::default()),
		Err(e) => return Err(Error::Io(e)),
	};
	let store: Store = match serde_json::from_slice(&bytes) {
		Ok(store) => store,
		Err(_) => {
			let _ = fs::rename(path, path.with_file_name("store.damaged.json"));
			return Ok(Store::default());
		}
	};
	// A newer Aurora wrote this, and the next save drops what it added.
	if store.version > STORE_VERSION {
		let copy = path.with_file_name(format!("store.v{}.json", store.version));
		if !copy.exists() {
			let _ = fs::copy(path, copy);
		}
	}
	Ok(migrate(store))
}

/// Version 1 had no `last`: whatever was at the head of the list was what
/// reopened. Adopting it here means an upgrade does not lose the open project.
/// Version 2 had no preferences, version 3 no `sidebar`, version 4 no
/// `expanded`, version 5 no right sidebar, version 6 neither the sidebar
/// widths nor the theme and manuscript font, and version 7 none of the session
/// preferences, version 8 no folded groups on the Book page, and version 9
/// neither the projects folder, forgotten books nor workspaces, and version
/// 10 no timeline views; serde's defaults are the whole migration for all nine, and
/// each of them is the behaviour that version already had.
/// Nothing is written back — the next save carries the new shape.
fn migrate(mut store: Store) -> Store {
	if store.version < STORE_VERSION {
		// Version 1 only. Left ungated, every later version would adopt the
		// head of the list too, turning a project the writer deliberately
		// closed back into the one that reopens on launch.
		if store.version < 2 && store.last.is_none() {
			store.last = store.recent.first().map(|project| project.root.clone());
		}
		store.version = STORE_VERSION;
	}
	store
}

/// Writes through a temporary file, so an interrupted save cannot leave a
/// half-written store behind.
fn save(path: &Path, store: &Store) -> Result<()> {
	if let Some(parent) = path.parent() {
		fs::create_dir_all(parent)?;
	}

	write_json(path, store)
}

/// Loads the store, applies the change and saves it, leaving the file alone
/// when the change left the store as it was.
pub fn update(path: &Path, change: impl FnOnce(&mut Store)) -> Result<()> {
	let mut store = load(path)?;
	let before = store.clone();
	change(&mut store);
	if store == before {
		return Ok(());
	}
	save(path, &store)
}

/// A damaged store reads as an empty one, so this always answers.
fn preferences(path: &Path) -> Result<Preferences> {
	Ok(load(path)?.preferences)
}

fn set_preferences(path: &Path, preferences: Preferences) -> Result<()> {
	update(path, |store| store.preferences = preferences)
}

#[tauri::command]
pub fn read_preferences(app: AppHandle) -> Result<Preferences> {
	preferences(&store_path(&app)?)
}

#[tauri::command]
pub fn write_preferences(app: AppHandle, preferences: Preferences) -> Result<()> {
	set_preferences(&store_path(&app)?, preferences)
}

/// An Aurora folder in Documents, or in the home folder on a system that has
/// no Documents folder.
fn projects_folder_in(documents: Option<PathBuf>, home: Option<PathBuf>) -> Option<PathBuf> {
	documents.or(home).map(|dir| dir.join("Aurora"))
}

/// What the writer is offered the first time Aurora asks where to keep books.
/// Nothing is created: the folder only has to exist once a project goes in it.
#[tauri::command]
pub fn default_projects_folder(app: AppHandle) -> Result<PathBuf> {
	let path = app.path();
	projects_folder_in(path.document_dir().ok(), path.home_dir().ok()).ok_or(Error::NoHomeDir)
}

/// The folders left open in one project, or `None` for a project the writer has
/// never opened or shut anything in.
fn expanded(path: &Path, root: &Path) -> Result<Option<Vec<Uuid>>> {
	Ok(load(path)?.expanded.remove(root))
}

/// An empty list is kept rather than dropping the project's entry, so a writer
/// who folds everything shut is not taken on the next launch for one who has
/// never touched the sidebar.
fn set_expanded(path: &Path, root: PathBuf, open: Vec<Uuid>) -> Result<()> {
	update(path, |store| {
		store.expanded.insert(root, open);
	})
}

/// The folders left open in one project, or `null` for a project the writer
/// has never folded or unfolded anything in, which opens on its sections.
#[tauri::command]
pub fn read_expanded(app: AppHandle, root: PathBuf) -> Result<Option<Vec<Uuid>>> {
	expanded(&store_path(&app)?, &root)
}

#[tauri::command]
pub fn write_expanded(app: AppHandle, root: PathBuf, open: Vec<Uuid>) -> Result<()> {
	set_expanded(&store_path(&app)?, root, open)
}

fn folded(path: &Path, root: &Path) -> Result<Vec<String>> {
	Ok(load(path)?.folded.remove(root).unwrap_or_default())
}

/// Nothing folded drops the project's entry, the same way the sidebar's does:
/// a page with every group open is the page nobody has touched.
fn set_folded(path: &Path, root: PathBuf, shut: Vec<String>) -> Result<()> {
	update(path, |store| {
		if shut.is_empty() {
			store.folded.remove(&root);
		} else {
			store.folded.insert(root, shut);
		}
	})
}

/// The groups folded shut on one project's Book page, which is none at all for
/// a project the writer has not folded anything in.
#[tauri::command]
pub fn read_folded(app: AppHandle, root: PathBuf) -> Result<Vec<String>> {
	folded(&store_path(&app)?, &root)
}

#[tauri::command]
pub fn write_folded(app: AppHandle, root: PathBuf, shut: Vec<String>) -> Result<()> {
	set_folded(&store_path(&app)?, root, shut)
}

fn workspace(path: &Path, root: &Path) -> Result<Option<Workspace>> {
	Ok(load(path)?.workspace.remove(root))
}

fn set_workspace(path: &Path, root: PathBuf, workspace: Workspace) -> Result<()> {
	update(path, |store| {
		store.workspace.insert(root, workspace);
	})
}

/// The tabs one project was left with, or `null` for a project that has never
/// been left on this machine.
#[tauri::command]
pub fn read_workspace(app: AppHandle, root: PathBuf) -> Result<Option<Workspace>> {
	workspace(&store_path(&app)?, &root)
}

#[tauri::command]
pub fn write_workspace(app: AppHandle, root: PathBuf, workspace: Workspace) -> Result<()> {
	set_workspace(&store_path(&app)?, root, workspace)
}

fn timeline_view(path: &Path, root: &Path) -> Result<TimelineView> {
	Ok(load(path)?.timeline.remove(root).unwrap_or_default())
}

/// A view back at the default drops the project's entry, as folded groups do.
fn set_timeline_view(path: &Path, root: PathBuf, view: TimelineView) -> Result<()> {
	update(path, |store| {
		if view == TimelineView::default() {
			store.timeline.remove(&root);
		} else {
			store.timeline.insert(root, view);
		}
	})
}

/// How one project's timeline was left, or the default for one never changed.
#[tauri::command]
pub fn read_timeline_view(app: AppHandle, root: PathBuf) -> Result<TimelineView> {
	timeline_view(&store_path(&app)?, &root)
}

#[tauri::command]
pub fn write_timeline_view(app: AppHandle, root: PathBuf, view: TimelineView) -> Result<()> {
	set_timeline_view(&store_path(&app)?, root, view)
}

#[cfg(test)]
mod tests {
	use super::*;

	fn at(seconds: i64) -> OffsetDateTime {
		OffsetDateTime::from_unix_timestamp(seconds).unwrap()
	}

	fn store_path(dir: &tempfile::TempDir) -> PathBuf {
		dir.path().join("config").join("store.json")
	}

	#[test]
	fn a_missing_store_reads_as_empty() {
		let dir = tempfile::tempdir().unwrap();
		assert_eq!(load(&store_path(&dir)).unwrap(), Store::default());
	}

	#[test]
	fn a_damaged_store_reads_as_empty() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(&path, "{ this is not json").unwrap();
		assert_eq!(load(&path).unwrap(), Store::default());
		assert_eq!(
			fs::read_to_string(dir.path().join("store.damaged.json")).unwrap(),
			"{ this is not json"
		);
	}

	#[test]
	fn a_store_missing_most_preferences_keeps_its_projects() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 10,
				"recent": [
					{
						"name": "Ithaca",
						"root": "/writing/Ithaca",
						"lastOpened": "2023-11-14T22:13:20Z"
					}
				],
				"preferences": { "toolbar": true }
			}"#,
		)
		.unwrap();

		let store = load(&path).unwrap();
		assert_eq!(store.recent.len(), 1);
		assert_eq!(store.preferences.measure, 68);
	}

	#[test]
	fn saving_creates_the_config_folder() {
		let dir = tempfile::tempdir().unwrap();
		let path = store_path(&dir);
		let mut store = Store::default();
		store.remember(
			"Ithaca",
			PathBuf::from("/writing/Ithaca"),
			at(1_700_000_000),
		);

		save(&path, &store).unwrap();
		assert_eq!(load(&path).unwrap(), store);
	}

	#[test]
	fn saving_leaves_no_temporary_file() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		save(&path, &Store::default()).unwrap();

		let left: Vec<_> = fs::read_dir(dir.path())
			.unwrap()
			.map(|entry| entry.unwrap().file_name())
			.collect();
		assert_eq!(left, ["store.json"]);
	}

	#[test]
	fn the_store_is_written_with_tabs() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let mut store = Store::default();
		store.remember(
			"Ithaca",
			PathBuf::from("/writing/Ithaca"),
			at(1_700_000_000),
		);
		save(&path, &store).unwrap();

		let json = fs::read_to_string(&path).unwrap();
		assert!(
			json.contains(&format!("\n\t\"version\": {STORE_VERSION}")),
			"expected tab indentation"
		);
		assert!(json.contains("\"lastOpened\": \"2023-11-14T22:13:20Z\""));
		assert!(json.ends_with("\n"));
	}

	#[test]
	fn the_newest_project_comes_first() {
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.remember("Penelope", PathBuf::from("/writing/Penelope"), at(2));

		assert_eq!(store.reopen().unwrap().name, "Penelope");
		assert_eq!(store.recent.len(), 2);
	}

	#[test]
	fn reopening_a_project_moves_it_without_duplicating() {
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.remember("Penelope", PathBuf::from("/writing/Penelope"), at(2));
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(3));

		assert_eq!(store.recent.len(), 2);
		assert_eq!(store.reopen().unwrap().name, "Ithaca");
		assert_eq!(store.reopen().unwrap().last_opened, at(3));
	}

	#[test]
	fn the_list_has_no_cap() {
		let mut store = Store::default();
		for n in 0..15 {
			store.remember(
				format!("Book {n}"),
				PathBuf::from(format!("/writing/{n}")),
				at(n),
			);
		}

		assert_eq!(store.recent.len(), 15);
		assert_eq!(store.reopen().unwrap().name, "Book 14");
	}

	#[test]
	fn opening_a_forgotten_project_puts_it_back() {
		let mut store = Store::default();
		let root = PathBuf::from("/writing/Ithaca");
		store.remember("Ithaca", root.clone(), at(1));
		store.forget(&root);
		store.forget(&root);
		assert_eq!(store.forgotten, vec![root.clone()]);

		store.remember("Ithaca", root, at(2));
		assert!(store.forgotten.is_empty());
	}

	#[test]
	fn a_forgotten_project_is_gone() {
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.forget(Path::new("/writing/Ithaca"));
		assert!(store.reopen().is_none());
	}

	#[test]
	fn closing_leaves_the_project_in_the_list() {
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.close();

		assert!(store.reopen().is_none(), "nothing reopens on launch");
		assert_eq!(store.recent.len(), 1, "but it is still one click away");
		assert_eq!(store.recent[0].name, "Ithaca");
	}

	#[test]
	fn opening_a_project_again_marks_it_for_reopening() {
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.close();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(2));

		assert_eq!(store.reopen().unwrap().name, "Ithaca");
	}

	#[test]
	fn forgetting_the_marked_project_does_not_promote_the_next_one() {
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.remember("Penelope", PathBuf::from("/writing/Penelope"), at(2));
		store.forget(Path::new("/writing/Penelope"));

		assert!(store.reopen().is_none());
		assert_eq!(store.recent.len(), 1);
	}

	#[test]
	fn forgetting_another_project_leaves_the_marker_alone() {
		let mut store = Store::default();
		store.remember("Penelope", PathBuf::from("/writing/Penelope"), at(1));
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(2));
		store.forget(Path::new("/writing/Penelope"));

		assert_eq!(store.reopen().unwrap().name, "Ithaca");
	}

	#[test]
	fn a_version_one_store_reopens_the_head_of_its_list() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 1,
				"recent": [
					{
						"name": "Ithaca",
						"root": "/writing/Ithaca",
						"lastOpened": "2023-11-14T22:13:20Z"
					}
				]
			}"#,
		)
		.unwrap();

		let store = load(&path).unwrap();
		assert_eq!(store.version, STORE_VERSION);
		assert_eq!(store.reopen().unwrap().name, "Ithaca");
	}

	#[test]
	fn a_version_two_store_gains_the_default_preferences() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 2,
				"last": "/writing/Ithaca",
				"recent": [
					{
						"name": "Ithaca",
						"root": "/writing/Ithaca",
						"lastOpened": "2023-11-14T22:13:20Z"
					}
				]
			}"#,
		)
		.unwrap();

		let store = load(&path).unwrap();
		assert_eq!(store.version, STORE_VERSION);
		assert_eq!(store.preferences, Preferences::default());
		assert_eq!(store.reopen().unwrap().name, "Ithaca");
	}

	// The version 1 rule adopts the head of the list as the project to reopen.
	// Running it on a version 2 store would undo a close the writer meant.
	#[test]
	fn a_version_two_store_that_was_closed_stays_closed() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 2,
				"recent": [
					{
						"name": "Ithaca",
						"root": "/writing/Ithaca",
						"lastOpened": "2023-11-14T22:13:20Z"
					}
				]
			}"#,
		)
		.unwrap();

		let store = load(&path).unwrap();
		assert!(store.reopen().is_none());
		assert_eq!(store.recent.len(), 1);
	}

	// A field added to Preferences without a default would fail the whole
	// Store's deserialization, and the recents list would be lost with it.
	#[test]
	fn preferences_written_before_a_field_existed_still_read() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 3,
				"recent": [],
				"preferences": {
					"toolbar": false,
					"focus": true,
					"measure": 80,
					"fontSize": 19,
					"lineHeight": 2.0
				}
			}"#,
		)
		.unwrap();

		let store = load(&path).unwrap();
		assert!(!store.preferences.toolbar);
		assert!(!store.preferences.typewriter);
		// The one field whose default is not its type's: a store that predates
		// it has to come back with the sidebar showing, not hidden.
		assert!(store.preferences.sidebar);
		assert_eq!(store.preferences.measure, 80);
		assert!(!store.preferences.right_sidebar);
		assert_eq!(
			store.preferences.right_sidebar_tab,
			RightSidebarTab::Synopsis
		);
		// The other two whose defaults are not their type's: zero-width
		// sidebars would come back invisible.
		assert_eq!(store.preferences.sidebar_width, 248);
		assert_eq!(store.preferences.right_sidebar_width, 300);
		// A split shared at zero would open with its left side gone.
		assert_eq!(store.preferences.split_share, 50);
		assert_eq!(store.preferences.theme, Theme::System);
		assert_eq!(
			store.preferences.manuscript_font,
			ManuscriptFont::Newsreader
		);
		// The session preferences all come back as the behaviour a store this
		// old already had: no default sprint, no target on a new document, a
		// gap of half an hour, a clock in the titlebar, and an eye on new
		// versions.
		assert_eq!(store.preferences.default_sprint, None);
		assert_eq!(store.preferences.default_sprint_unit, SprintUnit::Words);
		assert_eq!(store.preferences.default_target, None);
		assert_eq!(store.preferences.idle_minutes, 30);
		assert!(store.preferences.session_clock);
		assert!(store.preferences.check_for_updates);
		// Never asked, so the first New project asks.
		assert_eq!(store.preferences.projects_folder, None);
	}

	#[test]
	fn the_projects_folder_goes_in_documents() {
		assert_eq!(
			projects_folder_in(Some("/home/a/Documents".into()), Some("/home/a".into())),
			Some(PathBuf::from("/home/a/Documents/Aurora"))
		);
	}

	#[test]
	fn without_documents_the_projects_folder_goes_in_home() {
		assert_eq!(
			projects_folder_in(None, Some("/home/a".into())),
			Some(PathBuf::from("/home/a/Aurora"))
		);
	}

	#[test]
	fn without_a_home_there_is_no_projects_folder() {
		assert_eq!(projects_folder_in(None, None), None);
	}

	#[test]
	fn preferences_survive_a_save() {
		let dir = tempfile::tempdir().unwrap();
		let path = store_path(&dir);
		let wanted = Preferences {
			toolbar: false,
			focus: true,
			typewriter: true,
			sidebar: false,
			right_sidebar: true,
			right_sidebar_tab: RightSidebarTab::Mentions,
			versions_scope: VersionsScope::Project,
			sidebar_width: 300,
			right_sidebar_width: 360,
			split_share: 65,
			theme: Theme::Dark,
			manuscript_font: ManuscriptFont::PlexMono,
			default_sprint: Some(750),
			default_sprint_unit: SprintUnit::Minutes,
			default_target: Some(1500),
			idle_minutes: 45,
			session_clock: false,
			check_for_updates: false,
			projects_folder: Some("/home/a/Books".into()),
			measure: 80,
			font_size: 19,
			line_height: 2.0,
			shelf_view: ShelfView::List,
			binder_counts: false,
		};

		set_preferences(&path, wanted.clone()).unwrap();
		assert_eq!(preferences(&path).unwrap(), wanted);
	}

	#[test]
	fn changing_preferences_leaves_the_project_list_alone() {
		let dir = tempfile::tempdir().unwrap();
		let path = store_path(&dir);
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		save(&path, &store).unwrap();

		set_preferences(
			&path,
			Preferences {
				toolbar: false,
				..Preferences::default()
			},
		)
		.unwrap();

		let read_back = load(&path).unwrap();
		assert_eq!(read_back.reopen().unwrap().name, "Ithaca");
		assert!(!read_back.preferences.toolbar);
	}

	#[test]
	fn a_damaged_store_still_answers_for_preferences() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(&path, "{ this is not json").unwrap();
		assert_eq!(preferences(&path).unwrap(), Preferences::default());
	}

	#[test]
	fn a_closed_store_stays_closed_across_a_save() {
		let dir = tempfile::tempdir().unwrap();
		let path = store_path(&dir);
		let mut store = Store::default();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), at(1));
		store.close();
		save(&path, &store).unwrap();

		let read_back = load(&path).unwrap();
		assert!(read_back.reopen().is_none());
		assert_eq!(read_back.recent.len(), 1);
	}

	#[test]
	fn the_folders_left_open_come_back_project_by_project() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let ithaca = PathBuf::from("/writing/Ithaca");
		let rooks = PathBuf::from("/writing/Rooks");
		let part = Uuid::new_v4();

		set_expanded(&path, ithaca.clone(), vec![part]).unwrap();

		assert_eq!(expanded(&path, &ithaca).unwrap(), Some(vec![part]));
		assert_eq!(
			expanded(&path, &rooks).unwrap(),
			None,
			"one project's open folders are not another's"
		);
	}

	#[test]
	fn folding_everything_shut_is_not_taken_for_never_touched() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let ithaca = PathBuf::from("/writing/Ithaca");
		let rooks = PathBuf::from("/writing/Rooks");

		set_expanded(&path, ithaca.clone(), vec![Uuid::new_v4()]).unwrap();
		set_expanded(&path, ithaca.clone(), Vec::new()).unwrap();

		assert_eq!(expanded(&path, &ithaca).unwrap(), Some(Vec::new()));
		assert_eq!(expanded(&path, &rooks).unwrap(), None);
	}

	#[test]
	fn the_groups_folded_shut_come_back_project_by_project() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let ithaca = PathBuf::from("/writing/Ithaca");
		let rooks = PathBuf::from("/writing/Rooks");

		set_folded(&path, ithaca.clone(), vec!["publication".to_owned()]).unwrap();

		assert_eq!(folded(&path, &ithaca).unwrap(), ["publication"]);
		assert!(
			folded(&path, &rooks).unwrap().is_empty(),
			"one project's Book page is not another's"
		);
	}

	#[test]
	fn opening_every_group_again_leaves_no_entry_behind() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let ithaca = PathBuf::from("/writing/Ithaca");

		set_folded(&path, ithaca.clone(), vec!["people".to_owned()]).unwrap();
		set_folded(&path, ithaca, Vec::new()).unwrap();

		assert!(load(&path).unwrap().folded.is_empty());
	}

	fn left_open() -> Workspace {
		Workspace {
			tabs: vec![
				SavedTab::Document {
					id: Uuid::new_v4(),
					caret: Some(Caret {
						paragraph: 12,
						offset: 40,
					}),
					scroll: 860,
				},
				SavedTab::Folder { id: Uuid::new_v4() },
				SavedTab::Book,
				SavedTab::Trash,
				SavedTab::Search,
				SavedTab::Tag {
					tag: "Penelope".to_owned(),
				},
				SavedTab::Subject { id: Uuid::new_v4() },
			],
			active: Some(5),
			beside: Some(Beside { tab: 0, left: true }),
		}
	}

	#[test]
	fn a_timeline_view_comes_back_project_by_project() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let ithaca = PathBuf::from("/writing/Ithaca");
		let rooks = PathBuf::from("/writing/Rooks");
		let view = TimelineView {
			rows: TimelineRows::Scenes,
			level: SceneLevel::Part,
			hidden_characters: vec![Uuid::new_v4()],
			hidden_locations: vec![Uuid::new_v4(), Uuid::new_v4()],
			hidden_chapters: vec![Uuid::new_v4(), Uuid::new_v4()],
		};

		set_timeline_view(&path, ithaca.clone(), view.clone()).unwrap();

		assert_eq!(timeline_view(&path, &ithaca).unwrap(), view);
		assert_eq!(
			timeline_view(&path, &rooks).unwrap(),
			TimelineView::default()
		);

		set_timeline_view(&path, ithaca, TimelineView::default()).unwrap();
		assert!(load(&path).unwrap().timeline.is_empty());
	}

	#[test]
	fn the_scenes_view_comes_back() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let root = PathBuf::from("/writing/Ithaca");
		let view = TimelineView {
			rows: TimelineRows::Scenes,
			..TimelineView::default()
		};

		set_timeline_view(&path, root.clone(), view.clone()).unwrap();

		assert_eq!(timeline_view(&path, &root).unwrap(), view);
		assert_eq!(
			serde_json::to_value(TimelineRows::Scenes).unwrap(),
			"scenes"
		);
	}

	#[test]
	fn a_timeline_view_from_before_parts_and_chapters_still_reads() {
		let view: TimelineView = serde_json::from_value(serde_json::json!({
			"rows": "locations",
			"hiddenCharacters": [],
			"hiddenLocations": [],
		}))
		.unwrap();

		assert_eq!(view.rows, TimelineRows::Locations);
		assert_eq!(view.level, SceneLevel::Row);
		assert!(view.hidden_chapters.is_empty());
		assert_eq!(
			serde_json::to_value(SceneLevel::Chapter).unwrap(),
			"chapter"
		);
	}

	#[test]
	fn a_stored_chapters_or_parts_view_reads_as_scenes_by_chapter() {
		let hidden = Uuid::new_v4();
		for rows in ["chapters", "parts"] {
			let view: TimelineView = serde_json::from_value(serde_json::json!({
				"rows": rows,
				"hiddenChapters": [hidden],
				"hiddenParts": [Uuid::new_v4()],
			}))
			.unwrap();

			assert_eq!(view.rows, TimelineRows::Scenes, "{rows}");
			assert_eq!(view.level, SceneLevel::Chapter, "{rows}");
			assert_eq!(view.hidden_chapters, [hidden], "{rows}");
		}
	}

	#[test]
	fn a_view_with_an_unknown_rows_value_does_not_read() {
		let read: serde_json::Result<TimelineView> =
			serde_json::from_value(serde_json::json!({ "rows": "acts" }));
		assert!(read.is_err());
	}

	#[test]
	fn a_store_from_before_timelines_still_loads() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 10,
				"recent": [],
				"workspace": { "/writing/Ithaca": { "tabs": [{ "kind": "book" }], "active": 0 } }
			}"#,
		)
		.unwrap();

		let store = load(&path).unwrap();
		assert_eq!(store.workspace.len(), 1);
		assert!(store.timeline.is_empty());
	}

	#[test]
	fn the_search_panel_is_remembered() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 10,
				"recent": [],
				"preferences": {
					"toolbar": true,
					"focus": false,
					"rightSidebarTab": "search",
					"measure": 68,
					"fontSize": 16,
					"lineHeight": 1.7
				}
			}"#,
		)
		.unwrap();

		assert_eq!(
			load(&path).unwrap().preferences.right_sidebar_tab,
			RightSidebarTab::Search
		);
	}

	#[test]
	fn tabs_left_before_splits_existed_still_read() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		fs::write(
			&path,
			r#"{
				"version": 10,
				"recent": [],
				"workspace": {
					"/writing/Ithaca": { "tabs": [{ "kind": "book" }], "active": 0 }
				}
			}"#,
		)
		.unwrap();

		let left = workspace(&path, Path::new("/writing/Ithaca"))
			.unwrap()
			.unwrap();
		assert_eq!(left.tabs, vec![SavedTab::Book]);
		assert_eq!(left.beside, None);
	}

	#[test]
	fn the_tabs_a_project_was_left_with_come_back() {
		let dir = tempfile::tempdir().unwrap();
		let path = dir.path().join("store.json");
		let ithaca = PathBuf::from("/writing/Ithaca");
		let rooks = PathBuf::from("/writing/Rooks");
		let tabs = left_open();

		set_workspace(&path, ithaca.clone(), tabs.clone()).unwrap();

		assert_eq!(workspace(&path, &ithaca).unwrap(), Some(tabs));
		assert_eq!(
			workspace(&path, &rooks).unwrap(),
			None,
			"one project's tabs are not another's"
		);
	}

	#[test]
	fn pruning_drops_what_is_kept_for_a_folder_that_has_gone() {
		let mut store = Store::default();
		let gone = PathBuf::from("/writing/Gone");
		let here = PathBuf::from("/writing/Here");
		for root in [&gone, &here] {
			store.forgotten.push(root.clone());
			store.expanded.insert(root.clone(), Vec::new());
			store.folded.insert(root.clone(), Vec::new());
			store.workspace.insert(root.clone(), left_open());
		}

		assert!(store.prune(|root| root == here));

		assert_eq!(store.forgotten, vec![here.clone()]);
		assert_eq!(store.expanded.keys().collect::<Vec<_>>(), vec![&here]);
		assert_eq!(store.folded.keys().collect::<Vec<_>>(), vec![&here]);
		assert_eq!(store.workspace.keys().collect::<Vec<_>>(), vec![&here]);
		assert!(!store.prune(|root| root == here), "nothing left to drop");
	}

	#[test]
	fn forgetting_a_project_forgets_its_tabs() {
		let mut store = Store::default();
		let root = PathBuf::from("/writing/Ithaca");
		store.workspace.insert(root.clone(), left_open());

		store.forget(&root);

		assert!(store.workspace.is_empty());
	}

	#[test]
	fn forgetting_a_project_forgets_which_folders_were_open() {
		let mut store = Store::default();
		let root = PathBuf::from("/writing/Ithaca");
		store.remember("Ithaca", root.clone(), at(1));
		store.expanded.insert(root.clone(), vec![Uuid::new_v4()]);
		store
			.folded
			.insert(root.clone(), vec!["identity".to_owned()]);

		store.forget(&root);

		assert!(store.expanded.is_empty());
		assert!(store.folded.is_empty());
	}

	#[test]
	fn sub_second_precision_is_dropped() {
		let mut store = Store::default();
		let precise = OffsetDateTime::from_unix_timestamp_nanos(1_700_000_000_297_374_168).unwrap();
		store.remember("Ithaca", PathBuf::from("/writing/Ithaca"), precise);
		assert_eq!(store.reopen().unwrap().last_opened, at(1_700_000_000));
	}
}
