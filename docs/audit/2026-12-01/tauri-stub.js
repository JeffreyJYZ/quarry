// Capture-only browser shim: replaces the Tauri IPC surface so the Vite-rendered
// shell can show real layout without a native window. Not product code.
(() => {
	const ROOT = "/demo/quarry-audit";
	const MAIN = `${ROOT}/src/main.rs`;
	const LIB = `${ROOT}/src/lib.rs`;
	const CODE = `use std::collections::HashMap;

/// Entry point for the audit fixture.
fn main() {
    let mut scores: HashMap<&str, u32> = HashMap::new();
    scores.insert("rust", 42);
    scores.insert("cpp", 17);

    for (name, score) in &scores {
        println!("{name}: {score}");
    }

    let total: u32 = scores.values().sum();
    assert_eq!(total, 59);
}
`;
	const LIB_CODE = `pub mod parser;

#[derive(Debug, Clone)]
pub struct Span {
    pub start: usize,
    pub end: usize,
}

impl Span {
    pub fn len(&self) -> usize {
        self.end - self.start
    }
}
`;
	const callbacks = new Map();
	const listeners = new Map();
	let nextId = 1;
	window.__auditCalls = [];
	window.__auditEmit = (event, payload) => {
		for (const fn of listeners.get(event) ?? []) fn({ event, payload });
	};
	const invoke = (cmd, args = {}) => {
		window.__auditCalls.push({ cmd, args });
		switch (cmd) {
			case "read_settings":
				return Promise.resolve({
					settings: {
						lastRoot: ROOT,
						openFiles: [MAIN, LIB],
						activeFile: MAIN,
						railCollapsed: false,
						gitOpen: false,
						dockExpanded: true,
						dockTab: "problems",
						recentRoots: [ROOT],
						recentFiles: [MAIN, LIB],
						runConfigurations: [],
						runForms: [],
					},
					warning: null,
				});
			case "open_project":
				return Promise.resolve({
					root: ROOT,
					openedRoot: ROOT,
					name: "quarry-audit",
					kind: "cargo",
					buildRoot: ROOT,
					launchConfig: null,
				});
			case "read_text_file":
				return Promise.resolve({
					text: args.path === LIB ? LIB_CODE : CODE,
					encoding: null,
				});
			case "list_dir":
				if (args.path === ROOT)
					return Promise.resolve([
						{ name: "src", path: `${ROOT}/src`, isDir: true },
						{ name: "Cargo.toml", path: `${ROOT}/Cargo.toml`, isDir: false },
					]);
				return Promise.resolve([
					{ name: "main.rs", path: MAIN, isDir: false },
					{ name: "lib.rs", path: LIB, isDir: false },
				]);
			case "list_files":
				return Promise.resolve([MAIN, LIB, `${ROOT}/Cargo.toml`]);
			case "remember_root":
				return Promise.resolve([ROOT]);
			case "read_project_settings":
				return Promise.resolve({});
			case "git_status":
				return Promise.resolve({
					branch: "main",
					entries: [{ path: LIB, status: "modified", staged: false }],
					ahead: 1,
					behind: 0,
				});
			case "list_bookmarks":
				return Promise.resolve([
					{ path: MAIN, line: 8, text: "    assert_eq!(total, 59);" },
					{ path: LIB, line: 5, text: "pub struct Span {" },
				]);
			case "toolchains":
				return Promise.resolve({ tools: [] });
			case "pty_open":
				return Promise.resolve({ id: "pty-audit", pid: 4242 });
			case "search_project": {
				const lines = CODE.split("\n");
				const q = String(args.query ?? "").toLowerCase();
				const matches = [];
				lines.forEach((text, i) => {
					if (q.length > 0 && text.toLowerCase().includes(q))
						matches.push({ path: MAIN, line: i + 1, column: 1, text });
				});
				if (matches.length === 0 && q.length > 0)
					matches.push({ path: LIB, line: 3, column: 1, text: "pub struct Span {" });
				return Promise.resolve({ matches, truncated: false, durationMs: 3 });
			}
			case "plugin:app|version":
				return Promise.resolve("0.1.0-alpha.110");
			case "plugin:app|name":
				return Promise.resolve("quarry");
			case "plugin:app|identifier":
				return Promise.resolve("land.jyz.quarry");
			case "plugin:event|listen": {
				const id = String(nextId++);
				callbacks.set(id, args.handler);
				let event = String(args.event ?? "");
				if (event.includes("pty://output")) event = "pty://output";
				if (event.includes("pty://exited")) event = "pty://exited";
				const sink = listeners.get(event) ?? [];
				sink.push((payload) => {
					const cb = callbacks.get(id);
					if (typeof cb === "function") cb(payload);
				});
				listeners.set(event, sink);
				return Promise.resolve(id);
			}
			case "plugin:event|unlisten":
				return Promise.resolve(null);
			default:
				return Promise.resolve(null);
		}
	};
	window.__TAURI_INTERNALS__ = {
		invoke,
		transformCallback: (callback) => {
			const id = String(nextId++);
			callbacks.set(id, callback);
			return id;
		},
		unregisterCallback: (id) => callbacks.delete(String(id)),
		convertFileSrc: (path) => path,
	};
})();
