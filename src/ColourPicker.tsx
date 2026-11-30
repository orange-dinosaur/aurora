// The swatches a menu shows in place of its actions once Colour is chosen,
// the way Move to shows the folders.

import { useEffect, useRef, type CSSProperties } from "react";
import type { Swatch } from "./bindings/Swatch";
import Icon from "./Icon";
import { MenuItem } from "./Menu";
import { SWATCHES, swatchLabel, swatchVar } from "./swatches";

export type Colouring = {
	current: Swatch | null;
	/** What having no chosen colour is called: a subject's is automatic. */
	without: "Automatic" | "None";
	onChoose: (colour: Swatch | null) => void;
};

/**
 * With `onBack` it heads a menu it opened inside, as Move to does. Without,
 * it is the whole menu, and a line says whose colour it is.
 */
export default function ColourPicker({
	current,
	without,
	onChoose,
	onBack,
	of,
}: Colouring & { onBack?: () => void; of?: string }) {
	const back = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		back.current?.focus();
	}, []);

	return (
		<>
			{onBack === undefined ? (
				<p className="menu__note">Colour of {of}</p>
			) : (
				<button
					ref={back}
					type="button"
					className="menu__item menu__back"
					onClick={onBack}
				>
					<Icon name="chevron-left" />
					Colour
				</button>
			)}
			<div className="swatches">
				{SWATCHES.map((swatch) => (
					<button
						key={swatch}
						type="button"
						role="menuitemradio"
						aria-checked={swatch === current}
						aria-label={swatchLabel(swatch)}
						title={swatchLabel(swatch)}
						className="swatches__swatch"
						style={{ "--c": swatchVar(swatch) } as CSSProperties}
						onClick={() => onChoose(swatch)}
					/>
				))}
			</div>
			<MenuItem
				checked={current === null}
				onSelect={() => onChoose(null)}
			>
				{without}
			</MenuItem>
		</>
	);
}
