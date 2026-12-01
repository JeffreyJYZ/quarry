import type { ReactNode } from "react";

/**
 * What a window shows while its own state is still being read.
 *
 * A restored window must not paint the empty shell first and fill it in afterwards: the shell's first
 * frame is this placeholder, and the real shell mounts already holding the state the restore put
 * there. The window is also created hidden, so in the normal case nobody sees even this.
 */
export default function RestoreGate() {
	return (
		<div className="restoring" role="status">
			<span className="restoring-text">restoring…</span>
		</div>
	);
}

/**
 * Either the restoring placeholder or the shell, never both.
 *
 * `restoring` is the state the window mounts with — true until the read of its own entry settles,
 * whether it succeeded or threw — so this is a state decision, not a timing one.
 */
export function RestoreSwitch({
	restoring,
	children,
}: {
	restoring: boolean;
	children: ReactNode;
}) {
	if (restoring) return <RestoreGate />;
	return <>{children}</>;
}
