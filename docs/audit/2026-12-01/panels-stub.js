// Capture-only browser shim for the panels audit: replaces the Tauri IPC surface so the
// Vite-rendered shell shows real layout without a native window. Not product code.
// Mode is read from the URL hash: #empty (no project), #tab=tests|problems|run|debug|terminal.
(() => {
	window.addEventListener("error", (e) => {
		window.__auditError = String((e.error && e.error.stack) || e.message);
	});
	window.addEventListener("unhandledrejection", (e) => {
		window.__auditError = String((e.reason && e.reason.stack) || e.reason);
	});

	const hash = new URLSearchParams(String(location.hash).replace(/^#/, ""));
	const EMPTY = hash.get("empty") === "1";
	const TAB = hash.get("tab") || "problems";

	const ROOT = "/demo/quarry-audit";
	const MAIN = `${ROOT}/src/main.rs`;
	const LIB = `${ROOT}/src/lib.rs`;
	const TOML = `${ROOT}/Cargo.toml`;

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

	const ARRAY_COMMANDS = new Set([
		"lsp_symbols",
		"lsp_workspace_symbols",
		"lsp_definition",
		"lsp_implementation",
		"lsp_type_definition",
		"lsp_references",
		"lsp_code_actions",
		"lsp_inlay_hints",
		"lsp_document_highlights",
		"lsp_call_hierarchy_prepare",
		"lsp_call_hierarchy_calls",
		"lsp_prepare_type_hierarchy",
		"lsp_semantic_tokens",
		"toggle_bookmark",
		"git_branches",
		"git_log",
		"git_stage_hunks",
		"dap_set_breakpoints",
		"dap_set_breakpoints_ex",
		"dap_threads",
		"dap_frames",
		"dap_scopes",
		"dap_variables",
		"dap_disassemble",
		"dap_exception_filters",
		"list_processes",
	]);

	const callbacks = new Map();
	const listeners = new Map();
	let nextId = 1;
	window.__auditCalls = [];
	window.__auditEmit = (event, payload) => {
		for (const fn of listeners.get(event) ?? []) fn(payload);
	};
	window.__auditListeners = listeners;
	window.__auditCallbacks = callbacks;

	const diagnostic = (path, line, severity, message) => ({
		path,
		range: { start: { line, character: 4 }, end: { line, character: 18 } },
		severity,
		message,
		source: "rust-analyzer",
	});

	const projectInfo = () => ({
		root: ROOT,
		openedRoot: ROOT,
		name: "quarry-audit",
		kind: "cargo",
		buildRoot: ROOT,
		launchConfig: null,
	});

	const launchConfig = {
		program: `${ROOT}/target/debug/quarry-audit`,
		args: [],
		cwd: ROOT,
		stopOnEntry: false,
		initCommands: [],
	};

	const settings = EMPTY
		? {
				lastRoot: null,
				openFiles: [],
				activeFile: null,
				railCollapsed: false,
				gitOpen: false,
				dockExpanded: true,
				dockTab: TAB,
				recentRoots: [],
				recentFiles: [],
				runConfigurations: [],
				runForms: [],
			}
		: {
				lastRoot: ROOT,
				openFiles: [MAIN, LIB, TOML],
				activeFile: MAIN,
				railCollapsed: false,
				gitOpen: true,
				dockExpanded: true,
				dockTab: TAB,
				recentRoots: [ROOT],
				recentFiles: [MAIN, LIB],
				runConfigurations: [],
				runForms: [],
			};

	const invoke = (cmd, args = {}) => {
		window.__auditCalls.push({ cmd, args });
		switch (cmd) {
			case "read_settings":
				return Promise.resolve({ settings, warning: null });
			case "write_settings":
				return Promise.resolve(undefined);
			case "open_project":
				return Promise.resolve(projectInfo());
			case "read_text_file":
				return Promise.resolve({
					text:
						args.path === LIB
							? LIB_CODE
							: args.path === TOML
								? "[package]\nname = " + '"quarry-audit"\nversion = "0.1.0"\n'
								: CODE,
					encoding: "utf8",
				});
			case "write_text_file":
				return Promise.resolve(undefined);
			case "list_dir":
				if (args.path === ROOT || args.path === `${ROOT}/`) {
					return Promise.resolve([
						{ name: "src", path: `${ROOT}/src`, isDir: true },
						{ name: "Cargo.toml", path: TOML, isDir: false },
					]);
				}
				return Promise.resolve([
					{ name: "main.rs", path: MAIN, isDir: false },
					{ name: "lib.rs", path: LIB, isDir: false },
				]);
			case "list_files":
				return Promise.resolve([MAIN, LIB, TOML]);
			case "remember_root":
				return Promise.resolve([ROOT]);
			case "read_project_settings":
				return Promise.resolve({});
			case "write_project_settings":
				return Promise.resolve(undefined);
			case "git_status":
				return Promise.resolve({
					branch: "audit/panels",
					entries: [
						{ path: LIB, status: "modified", staged: false },
						{ path: MAIN, status: "modified", staged: true },
					],
					ahead: 2,
					behind: 0,
				});
			case "git_log":
				return Promise.resolve([
					{
						hash: "5be4730",
						subject: "chore: bump to 0.1.0-alpha.110 (#246)",
						author: "jyzbot",
						when: "2h",
					},
					{
						hash: "1a2b3c4",
						subject: "feat: flat terminal surface",
						author: "jyzbot",
						when: "1d",
					},
					{
						hash: "9f8e7d6",
						subject: "fix: dock tab keeps its scroll",
						author: "jyzbot",
						when: "3d",
					},
				]);
			case "git_branches":
				return Promise.resolve([
					{ name: "audit/panels", current: true },
					{ name: "main", current: false },
				]);
			case "git_file_diff":
				return Promise.resolve({
					path: args.path ?? LIB,
					diff: "--- a/src/lib.rs\n+++ b/src/lib.rs\n@@ -8,3 +8,3 @@\n-    pub end: usize,\n+    pub end: usize, // inclusive\n",
					binary: false,
				});
			case "list_bookmarks":
				return Promise.resolve([
					{ path: MAIN, line: 8, text: "    assert_eq!(total, 59);" },
					{ path: LIB, line: 5, text: "pub struct Span {" },
				]);
			case "toolchains":
				return Promise.resolve({
					tools: [
						{ name: "rustc", path: "/opt/homebrew/bin/rustc", version: "1.94.0" },
						{ name: "clangd", path: "/usr/bin/clangd", version: "21.0.0" },
					],
				});
			case "read_launch_config":
				return Promise.resolve({
					configurations: [
						{
							name: "quarry-audit",
							program: launchConfig.program,
							args: [],
							cwd: ROOT,
						},
					],
				});
			case "list_run_targets":
				return Promise.resolve([
					{
						id: "cargo:quarry-audit",
						label: "quarry-audit",
						kind: "cargo",
						package: "quarry-audit",
						target: "quarry-audit",
					},
				]);
			case "default_launch_config":
			case "resolve_launch_config":
				return Promise.resolve(launchConfig);
			case "list_tests":
				return Promise.resolve({
					items: [
						{ name: "parses_span", binary: MAIN, suite: "cargo" },
						{ name: "span_len_matches", binary: MAIN, suite: "cargo" },
						{ name: "keeps_both_ends", binary: LIB, suite: "cargo" },
						{
							name: "Matcher.HandlesEmptyInput",
							binary: "build/matcher_test",
							suite: "gtest",
						},
					],
					program: "build/matcher_test",
					notes: [],
				});
			case "search_project": {
				const q = String(args.query ?? "").toLowerCase();
				const rows = CODE.split("\n")
					.map((text, i) => ({ path: MAIN, line: i + 1, column: 1, text }))
					.filter((row) => q.length > 0 && row.text.toLowerCase().includes(q));
				return Promise.resolve({ matches: rows, truncated: false, durationMs: 4 });
			}
			case "pty_open":
				return Promise.resolve({ id: "pty-audit", pid: 4242 });
			case "pty_write":
			case "pty_resize":
			case "pty_close":
				return Promise.resolve(undefined);
			case "watch_start":
			case "watch_stop":
			case "lsp_watched_files":
			case "dap_stop":
			case "dap_continue":
			case "dap_step":
			case "dap_configuration_done":
				return Promise.resolve(undefined);
			case "lsp_open_document":
			case "lsp_change_document":
				return Promise.resolve(1);
			case "lsp_close_document":
				return Promise.resolve(undefined);
			case "start_lsp":
				return Promise.resolve({ root: ROOT, server: "rust-analyzer", version: "1.94.0" });
			case "list_processes":
				return Promise.resolve([]);
			case "build_project":
				return Promise.resolve({
					success: false,
					diagnostics: [diagnostic(MAIN, 9, 1, "cannot find value `totl` in this scope")],
					durationMs: 1840,
					summary: "error[E0425]: cannot find value `totl` in this scope",
					artifact: null,
				});
			case "log_ui_error":
				return Promise.resolve("ok");
			case "version":
			case "plugin:app|version":
				return Promise.resolve("0.1.0-alpha.110");
			case "plugin:app|name":
				return Promise.resolve("quarry");
			case "plugin:app|identifier":
				return Promise.resolve("land.jyz.quarry");
			case "plugin:event|listen": {
				const id = String(nextId++);
				const handlerId = String(args.handler);
				const event = String(args.event ?? "");
				const sink = listeners.get(event) ?? [];
				sink.push((payload) => {
					const cb = callbacks.get(handlerId);
					if (typeof cb === "function") cb({ event, id: handlerId, payload });
				});
				listeners.set(event, sink);
				return Promise.resolve(id);
			}
			case "plugin:event|unlisten":
				return Promise.resolve(null);
			default:
				return Promise.resolve(ARRAY_COMMANDS.has(cmd) ? [] : null);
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
		unregisterListener: (_event, id) => {
			callbacks.delete(String(id));
			return Promise.resolve();
		},
		convertFileSrc: (path) => path,
	};
	window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
		unregisterListener: (_event, id) => callbacks.delete(String(id)),
		unregisterCallback: (id) => callbacks.delete(String(id)),
	};

	if (EMPTY) return;
	const publish = () => {
		window.__publishTick = (window.__publishTick || 0) + 1;
		window.__publishLast = {
			sinks: (listeners.get("lsp://diagnostics") || []).length,
			cbs: callbacks.size,
		};
		window.__auditEmit("lsp://diagnostics", {
			root: ROOT,
			path: MAIN,
			diagnostics: [
				diagnostic(MAIN, 9, 1, "cannot find value `totl` in this scope"),
				diagnostic(MAIN, 4, 2, "unused import: `std::collections::HashMap`"),
			],
		});
		window.__auditEmit("lsp://diagnostics", {
			root: ROOT,
			path: LIB,
			diagnostics: [diagnostic(LIB, 12, 3, "this method has no doc comment")],
		});
		window.__auditEmit("pty://output", {
			id: "pty-audit",
			data: "$ cargo run --quiet\nquarry-audit: compiling 42 crates\n",
		});
		window.__auditEmit("run://output", {
			runId: "run-audit",
			seq: 1,
			stream: "stdout",
			line: "   Compiling quarry-app v0.1.0",
			more: false,
		});
	};
	setTimeout(publish, 3000);
	setInterval(publish, 3000);
})();
