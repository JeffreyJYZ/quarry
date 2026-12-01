import { useCallback, useEffect, useRef, useState } from "react";
import { type KeybindingMap } from "@/lib/keybindings/model";
import { setChords } from "@/lib/keybindings/store";
import { DEFAULT_PANEL_SIZES, type PanelName, resizePanel } from "@/lib/layout/model";
import {
	readProjectSettings,
	type ToolchainReport,
	toolchains,
	writeProjectSettings,
} from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";
import { normalizeKeybindings } from "@/lib/keybindings/bindings";
import { normalizePreferences } from "@/lib/settings/model";
import {
	DEFAULT_PREFERENCES,
	DEFAULT_PROJECT_SETTINGS,
	effectivePreferences,
	normalizeProjectSettings,
	type Preferences,
	type ProjectSettings,
} from "@/lib/settings/model";
import type { BuildProfile } from "@/ui/app/shellShortcuts";
import { useTheme } from "@/ui/app/useTheme";
import { startupMark } from "@/lib/startupMarks";

/**
 * Preferences and this project's overrides.
 *
 * The project file is the narrower layer: a value there wins over the user-wide one, which is why
 * every consumer reads `effective` rather than `preferences` directly.
 */
export function useSettings(options: {
	root: string | null;
	onNotice: (message: string) => void;
	onOpenSettings: () => void;
}) {
	const { root, onNotice, onOpenSettings } = options;
	const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
	/** The user's rebindings, defaults filled in; held here so persistence writes them back. */
	/** The overrides this run holds; an untouched command falls back to its documented chord. */
	const [keybindings, setKeybindings] = useState<KeybindingMap>({});
	const [projectSettings, setProjectSettings] = useState<ProjectSettings | null>(null);
	const [report, setReport] = useState<ToolchainReport | null>(null);
	const writeQueue = useRef<Promise<void>>(Promise.resolve());

	useEffect(() => {
		let cancelled = false;
		toolchains().then(
			(next) => {
				if (!cancelled) {
					setReport(next);
					startupMark("toolchains-done");
				}
			},
			() => {
				if (!cancelled) {
					setReport(null);
					startupMark("toolchains-done");
				}
			},
		);
		return () => {
			cancelled = true;
		};
	}, []);

	useEffect(() => {
		if (root === null) {
			setProjectSettings(null);
			return;
		}
		let cancelled = false;
		void readProjectSettings(root).then(
			(next) => {
				if (!cancelled) setProjectSettings(normalizeProjectSettings(next));
			},
			() => {
				if (!cancelled) setProjectSettings(null);
			},
		);
		return () => {
			cancelled = true;
		};
	}, [root]);

	/** Writes run one after another so a burst of clicks cannot land out of order. */
	const handleProjectSettingsChange = useCallback(
		(next: ProjectSettings | null) => {
			setProjectSettings(next);
			if (root === null) return;
			writeQueue.current = writeQueue.current
				.then(() => writeProjectSettings(root, next ?? DEFAULT_PROJECT_SETTINGS))
				.catch((error: unknown) => onNotice(describeError(error)));
		},
		[root, onNotice],
	);

	/** A profile picked in the toolbar lands in the project's overrides when one is open. */
	const applyBuildProfile = useCallback(
		(profile: BuildProfile) => {
			if (root === null) {
				setPreferences((current) => ({ ...current, buildProfile: profile }));
				return;
			}
			handleProjectSettingsChange({
				...(projectSettings ?? DEFAULT_PROJECT_SETTINGS),
				buildProfile: profile,
			});
		},
		[root, handleProjectSettingsChange, projectSettings],
	);

	const handlePanelResize = useCallback((name: PanelName, px: number) => {
		setPreferences((current) => ({
			...current,
			panelSizes: resizePanel(current.panelSizes, name, px),
		}));
	}, []);

	const resetPanels = useCallback(() => {
		setPreferences((current) => ({ ...current, panelSizes: DEFAULT_PANEL_SIZES }));
	}, []);

	// Cmd+, opens the settings page from anywhere, including inside the editor.
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
			if (event.key !== ",") return;
			event.preventDefault();
			onOpenSettings();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [onOpenSettings]);

	/** Publish a rebinding to the keystroke store, so it applies without a restart. */
	const applyKeybindings = useCallback((next: KeybindingMap) => {
		setKeybindings(next);
		setChords(next);
	}, []);

	/** The restored preferences, normalised the same way a page edit is. */
	const restorePreferences = useCallback((next: Preferences | undefined) => {
		setPreferences(normalizePreferences(next));
	}, []);

	/** The restored rebindings, with the documented chords filled in around them. */
	const restoreKeybindings = useCallback(
		(next: KeybindingMap) => {
			applyKeybindings(normalizeKeybindings(next));
		},
		[applyKeybindings],
	);

	/**
	 * The restored map arrives after the first render, so the store has to be told twice: once with
	 * the defaults this hook starts from and once with whatever the file held.
	 */
	useEffect(() => {
		setChords(keybindings);
	}, [keybindings]);

	const effective = effectivePreferences(preferences, projectSettings);
	// Painting happens in the hook, so a switch from the settings page repaints without a reload.
	const theme = useTheme(preferences);

	return {
		preferences,
		setPreferences,
		keybindings,
		setKeybindings: applyKeybindings,
		restorePreferences,
		restoreKeybindings,
		projectSettings,
		handleProjectSettingsChange,
		applyBuildProfile,
		handlePanelResize,
		resetPanels,
		onNotice,
		report,
		effective,
		theme,
		buildProfile: effective.buildProfile,
		panels: effective.panelSizes,
	};
}

export type SettingsModel = ReturnType<typeof useSettings>;
