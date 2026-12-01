// A view's heading that turns into a field on a double click, so a name can be
// changed where it is read. The field is the sidebar's, laid over the heading
// in its own font.

import { useState } from "react";
import { failure } from "./errors";
import NameField from "./NameField";

type Props = {
	name: string;
	className: string;
	placeholder: string;
	/** Absent when the name cannot change now, as during a merge. */
	onRename?: (name: string) => Promise<unknown>;
};

type Editing =
	{ kind: "closed" } | { kind: "open"; busy: boolean; error: string | null };

export default function TitleField({
	name,
	className,
	placeholder,
	onRename,
}: Props) {
	const [editing, setEditing] = useState<Editing>({ kind: "closed" });

	if (editing.kind === "closed" || onRename === undefined) {
		return (
			<h2
				className={className}
				onDoubleClick={
					onRename &&
					(() =>
						setEditing({ kind: "open", busy: false, error: null }))
				}
			>
				{name}
			</h2>
		);
	}

	async function submit(next: string) {
		if (onRename === undefined || next.trim() === name) {
			setEditing({ kind: "closed" });
			return;
		}
		setEditing({ kind: "open", busy: true, error: null });
		try {
			await onRename(next);
			setEditing({ kind: "closed" });
		} catch (error) {
			setEditing({
				kind: "open",
				busy: false,
				error: failure(error).message,
			});
		}
	}

	return (
		<div className={`${className} titlefield`}>
			<NameField
				label={`New name for ${name}`}
				placeholder={placeholder}
				initial={name}
				busy={editing.busy}
				working="Renaming…"
				error={editing.error}
				onSubmit={(next) => void submit(next)}
				onCancel={() => setEditing({ kind: "closed" })}
			/>
		</div>
	);
}
