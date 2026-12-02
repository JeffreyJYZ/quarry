import type { RunConfiguration } from "@/lib/project/api";
import { useRunControls, type RunControls } from "@/ui/app/useRunControls";

/**
 * The shell's run controls keep their saved configurations in a ref, so a project switch can hand
 * the restored list in without re-creating the hook that owns the process.
 */
export function useShellRunControls(
	root: string | null,
	configurations: { current: RunConfiguration[] },
	onNotice: (message: string) => void,
): RunControls {
	return useRunControls({
		root,
		initialConfigurations: configurations.current,
		onConfigurationsChange: (next) => {
			configurations.current = next;
		},
		onNotice,
	});
}
