import { useCallback, useEffect, useRef, useState } from "react";
import { listTests, runTest, type TestItem, type TestReport } from "@/lib/project/api";
import { describeError } from "@/lib/project/errors";
import { NO_RESULTS, NO_RUNNING, type TestsController } from "@/lib/tests/controller";
import { runAllSummary, runAllTests } from "@/lib/tests/runAll";

export type { TestsController };

/**
 * Owns the test list and the run results for one project.
 *
 * The results live here, above the dock, so a tab switch or a closed dock keeps them and only a
 * different project clears them. Every rejected command becomes one line, never a thrown error.
 */
export function useTests(root: string | null): TestsController {
	const [items, setItems] = useState<TestItem[]>([]);
	const [itemsFor, setItemsFor] = useState<string | null>(null);
	const [program, setProgram] = useState<string | null>(null);
	const [notes, setNotes] = useState<string[]>([]);
	const [results, setResults] = useState<Map<string, TestReport>>(new Map());
	const [resultsFor, setResultsFor] = useState<string | null>(null);
	const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
	const [loading, setLoading] = useState(false);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [summary, setSummary] = useState<string | null>(null);
	const [runAllProgress, setRunAllProgress] = useState<{ done: number; total: number } | null>(
		null,
	);
	const loadingRef = useRef(false);
	/** Name → suite from the loaded list, so every run button routes by suite, not by name shape. */
	const suitesRef = useRef<Map<string, string>>(new Map());
	const loadedFor = useRef<string | null>(null);
	const runningRef = useRef<Set<string>>(new Set());
	const runningAll = useRef(false);
	/** Bumped when the project changes, so a walk for the previous one can be retired. */
	const runAllToken = useRef(0);

	/* A different project starts from an empty list and no results. */
	useEffect(() => {
		setItems([]);
		setItemsFor(root);
		setProgram(null);
		setNotes([]);
		setResults(new Map());
		setResultsFor(null);
		setRunning(new Set());
		setLoadError(null);
		setSummary(null);
		setRunAllProgress(null);
		loadedFor.current = null;
		suitesRef.current = new Map();
		runningRef.current = new Set();
		runAllToken.current += 1;
		runningAll.current = false;
	}, [root]);

	const load = useCallback(() => {
		if (root === null || loadingRef.current || loadedFor.current === root) {
			return;
		}
		const target = root;
		loadingRef.current = true;
		setLoading(true);
		setLoadError(null);
		void (async () => {
			try {
				const found = await listTests(target);
				loadedFor.current = target;
				suitesRef.current = new Map(found.items.map((item) => [item.name, item.suite]));
				setItems(found.items);
				setProgram(found.program);
				setNotes(found.notes);
				setItemsFor(target);
			} catch (error) {
				setLoadError(describeError(error));
			} finally {
				loadingRef.current = false;
				setLoading(false);
			}
		})();
	}, [root]);

	/* Discovery is expensive, so a reload only refreshes a list that was already asked for. */
	const reload = useCallback(() => {
		if (loadedFor.current === null) return;
		loadedFor.current = null;
		load();
	}, [load]);

	const runOne = useCallback(
		async (name: string): Promise<TestReport | null> => {
			if (root === null || runningRef.current.has(name)) {
				return null;
			}
			const target = root;
			runningRef.current.add(name);
			setRunning(new Set(runningRef.current));
			let report: TestReport;
			try {
				report = await runTest(target, name, suitesRef.current.get(name) ?? "");
			} catch (error) {
				report = { name, passed: false, output: describeError(error), durationMs: 0 };
			}
			setResults((current) => {
				const next = new Map(current);
				next.set(name, report);
				return next;
			});
			setResultsFor(target);
			runningRef.current.delete(name);
			setRunning(new Set(runningRef.current));
			return report;
		},
		[root],
	);

	/* `Run all` walks the filtered list in order and stops at the first failure. */
	const runAll = useCallback(
		async (names: string[]): Promise<void> => {
			if (root === null || runningAll.current) {
				return;
			}
			if (names.length === 0) {
				setSummary("Nothing to run");
				return;
			}
			runningAll.current = true;
			runAllToken.current += 1;
			const token = runAllToken.current;
			const current = () => runAllToken.current === token;
			setRunAllProgress({ done: 0, total: names.length });
			try {
				const result = await runAllTests({
					names,
					runOne,
					onProgress: (done, total) => {
						if (current()) setRunAllProgress({ done, total });
					},
					isCurrent: current,
				});
				if (result !== null && current()) setSummary(runAllSummary(result));
			} finally {
				if (current()) {
					runningAll.current = false;
					setRunAllProgress(null);
				}
			}
		},
		[root, runOne],
	);

	const clearResults = useCallback(() => {
		setResults(new Map());
		setResultsFor(root);
	}, [root]);

	/* Results from another project never show up in this one. */
	const visibleItems = itemsFor === root ? items : [];
	const visibleResults = resultsFor === root ? results : NO_RESULTS;

	return {
		items: visibleItems,
		loading,
		loadError,
		program: itemsFor === root ? program : null,
		notes: itemsFor === root ? notes : [],
		results: visibleResults,
		running: running.size > 0 ? running : NO_RUNNING,
		summary,
		runAllProgress,
		load,
		reload,
		runOne: (name: string) => {
			void runOne(name);
		},
		runAll: (names: string[]) => {
			void runAll(names);
		},
		clearResults,
	};
}
