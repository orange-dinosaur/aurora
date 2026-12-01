// One document in the sidebar: its title, whether it is waiting to be written,
// and what may be done to it. It draws the field instead when it is the row
// being retitled, and is not draggable while it does.

import { useState, type CSSProperties, type ReactNode } from "react";
import type { Swatch } from "./bindings/Swatch";
import { swatchVar } from "./swatches";
import { documentPlaceholder } from "./kinds";
import { useRightClick } from "./Menu";
import RowMenu, { RowShell } from "./RowMenu";
import { isSubject } from "./subjects";
import { canTry } from "./takes";
import type { Row } from "./tree";
import { inManuscript } from "./tree";
import type { Draggable } from "./reorder";
import Icon from "./Icon";
import type { Retitling } from "./rows";
import { Count } from "./RowProgress";
import { TargetField, type Aim } from "./Target";

type Props = {
	root: string;
	row: Extract<Row, { kind: "document" }>;
	/** Whether it is the tab showing. */
	current: boolean;
	/** Whether it holds changes that have not reached disk yet. */
	unsaved: boolean;
	/** Set only on the row being retitled. */
	renaming: Retitling | null;
	drag: Draggable;
	merging: boolean;
	/** Opens it, beside on the side the writer is not in. */
	onOpen: (beside: boolean) => void;
	/** Opens the page about it, which only a subject has. */
	onSubject: () => void;
	onTry: () => void;
	onMove: (parentId: string, index: number) => void;
	onRename: () => void;
	onTarget: Aim;
	onColour: (colour: Swatch | null) => void;
	onDelete: () => void;
	onRetitle: (name: string) => void;
	onCancelRetitle: () => void;
	/** Drawn right after the row. */
	after: ReactNode;
};

export default function DocumentRow({
	root,
	row,
	current,
	unsaved,
	renaming,
	drag,
	merging,
	onOpen,
	onSubject,
	onTry,
	onMove,
	onRename,
	onTarget,
	onColour,
	onDelete,
	onRetitle,
	onCancelRetitle,
	after,
}: Props) {
	const document = row.document;
	const pointer = useRightClick();
	const [aiming, setAiming] = useState(false);
	const subject = isSubject(document.trail);

	const icon = (
		<span
			className="row__icon"
			aria-hidden="true"
			data-coloured={row.colour === null ? undefined : ""}
			style={
				row.colour === null
					? undefined
					: ({ "--c": swatchVar(row.colour) } as CSSProperties)
			}
		>
			<Icon name="file" />
		</span>
	);

	const title = (
		<>
			{icon}
			<span className="row__name">
				<span className="document__title">{document.title}</span>
				{/* Always in the row and faded when there is nothing to say, so
				    the title never shifts as the writer types. */}
				<span
					className="document__dirty"
					data-dirty={unsaved ? "" : undefined}
					aria-hidden="true"
				/>
				{unsaved && <span className="visually-hidden"> (unsaved)</span>}
			</span>
		</>
	);

	return (
		<RowShell
			depth={row.depth}
			dim={row.dim}
			counted={inManuscript(row)}
			renaming={renaming}
			name={document.title}
			placeholder={documentPlaceholder(document.trail[0])}
			icon={icon}
			drag={aiming ? null : drag}
			onContextMenu={pointer.open}
			onRetitle={onRetitle}
			onCancelRetitle={onCancelRetitle}
			after={after}
		>
			{aiming ? (
				// A form cannot sit inside a button, so the row is drawn
				// without one while its count is a field.
				<div
					className="document"
					aria-current={current ? "page" : undefined}
				>
					{title}
					<TargetField
						compact
						target={document.target}
						pages={row.pages}
						onTarget={onTarget}
						onDone={() => setAiming(false)}
					/>
				</div>
			) : (
				<button
					type="button"
					className="document tree__row"
					data-depth={row.depth}
					aria-current={current ? "page" : undefined}
					onClick={() => onOpen(false)}
					onDoubleClick={merging ? undefined : onRename}
				>
					{title}
					<Count
						words={row.words}
						pages={row.pages}
						target={document.target}
					/>
				</button>
			)}
			<RowMenu
				label={`Actions for ${document.title}`}
				pointer={pointer}
				root={root}
				ordering={{ index: row.index, count: row.siblings }}
				moving={{
					id: document.id,
					kind: null,
					folder: false,
					from: row.group,
				}}
				onSubject={subject ? onSubject : undefined}
				onTry={canTry(document.trail) ? onTry : undefined}
				colouring={
					subject || inManuscript(row)
						? {
								current: row.colour,
								without: subject ? "Automatic" : "None",
								onChoose: onColour,
							}
						: undefined
				}
				merging={merging}
				onMove={onMove}
				onBeside={() => onOpen(true)}
				onRename={onRename}
				onTarget={() => setAiming(true)}
				onDelete={onDelete}
			/>
		</RowShell>
	);
}
