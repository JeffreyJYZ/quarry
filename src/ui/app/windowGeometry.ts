import type { WindowGeometry } from "@/lib/project/api";

/**
 * Where this window is on screen, in logical pixels.
 *
 * Read from the live window rather than from React state: the OS owns the frame, so the only honest
 * source is the window itself at the moment it is written. Outside Tauri (a browser, a unit test)
 * there is no window to ask and no rectangle to restore, so the answer is `null`.
 */
export async function currentGeometry(): Promise<WindowGeometry | null> {
	try {
		const { getCurrentWindow } = await import("@tauri-apps/api/window");
		const window = getCurrentWindow();
		const [maximized, position, size, scale] = await Promise.all([
			window.isMaximized(),
			window.outerPosition(),
			window.innerSize(),
			window.scaleFactor(),
		]);
		return {
			x: position.x / scale,
			y: position.y / scale,
			width: size.width / scale,
			height: size.height / scale,
			maximized,
		};
	} catch {
		return null;
	}
}
