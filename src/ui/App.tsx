import AppView from "@/ui/app/AppView";
import { RestoreSwitch } from "@/ui/app/RestoreGate";
import { useShell } from "@/ui/app/useShell";
import "@/ui/styles.css";

/**
 * The window's frame.
 *
 * Nothing of the shell is rendered until this window's restore has applied its state, so the first
 * frame a restored window paints is its restored self. The window is also built hidden and revealed
 * once the restore settles, which is what keeps even the placeholder off screen.
 */
export default function App() {
	const shell = useShell();
	return (
		<RestoreSwitch restoring={shell.restoring}>
			<AppView model={shell} />
		</RestoreSwitch>
	);
}
