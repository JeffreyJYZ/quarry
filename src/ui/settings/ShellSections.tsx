import type { JSX } from "react";
import {
	BUILD_PROFILE_LABELS,
	BUILD_PROFILES,
	type BuildProfile,
	DEFAULT_PREFERENCES,
	type Preferences,
} from "@/lib/settings/model";

import { Segmented } from "./controls";

type PanelSizes = Preferences["panelSizes"];

/** A panel size and the name of the pane it sizes, in the order the hint reads them. */
const PANEL_FIELDS: { key: keyof PanelSizes; label: string }[] = [
	{ key: "railWidth", label: "Explorer width" },
	{ key: "dockHeight", label: "dock height" },
	{ key: "terminalHeight", label: "terminal height" },
	{ key: "terminalWidth", label: "terminal width" },
];

/** "Explorer width 240 · dock height 260 · …", so no number ever appears without its legend. */
export function panelSizeLine(sizes: PanelSizes): string {
	return PANEL_FIELDS.map(({ key, label }) => `${label} ${sizes[key]}`).join(" · ");
}

/** True when every size is the default, so the hint need not print the same numbers twice. */
export function panelSizesAtDefaults(sizes: PanelSizes): boolean {
	return PANEL_FIELDS.every(({ key }) => sizes[key] === DEFAULT_PREFERENCES.panelSizes[key]);
}

/** Build profile, update checks and panel sizes: the sections that drive the shell itself. */
export function ShellSections(props: {
	user: Preferences;
	onChange: (patch: Partial<Preferences>) => void;
	onResetPanels: () => void;
}): JSX.Element {
	const { user, onChange, onResetPanels } = props;
	const atDefaults = panelSizesAtDefaults(user.panelSizes);
	return (
		<>
			<section className="settings-section">
				<h3 className="settings-heading">Build</h3>
				<div className="settings-row">
					<span>Default profile</span>
					<Segmented<BuildProfile>
						label="Default build profile"
						value={user.buildProfile}
						options={BUILD_PROFILES.map((profile) => ({
							value: profile,
							label: BUILD_PROFILE_LABELS[profile],
						}))}
						onChange={(next) => {
							if (next !== null) onChange({ buildProfile: next });
						}}
					/>
				</div>
			</section>

			<section className="settings-section">
				<h3 className="settings-heading">Panels</h3>
				<div className="settings-row">
					<span>Panel sizes</span>
					<button type="button" className="button" onClick={onResetPanels}>
						Reset panel sizes
					</button>
				</div>
				<p className="settings-hint">
					{panelSizeLine(user.panelSizes)}.{" "}
					{atDefaults
						? "These are the defaults."
						: `Defaults are ${panelSizeLine(DEFAULT_PREFERENCES.panelSizes)}.`}
				</p>
			</section>
		</>
	);
}
