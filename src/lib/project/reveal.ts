import { revealItemInDir } from "@tauri-apps/plugin-opener";

/** Show `path` in the platform's file manager. */
export async function revealPath(path: string): Promise<void> {
	await revealItemInDir(path);
}
