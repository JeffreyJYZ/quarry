#![allow(unused_imports)]

use super::*;
use grep_searcher::SearcherBuilder;

/// Drives one search over the walk, in process.
///
/// The stop flag is checked before every file, so a cancel or a newer query ends the run within one
/// file rather than one I/O wait. Nothing here spawns a process, and nothing resolves a program: the
/// search works on a machine that has no `rg` installed at all.
pub fn search(
    root: &str,
    query: &str,
    max_results: u32,
    case_sensitive: bool,
    fixed_strings: bool,
) -> Result<SearchReport, String> {
    let started = Instant::now();
    let root = absolute_root(root);

    let report = |matches: Vec<SearchMatch>, truncated: bool| SearchReport {
        matches,
        truncated,
        duration_ms: elapsed_ms(started),
    };

    if max_results == 0 {
        return Ok(report(Vec::new(), false));
    }

    let matcher = build_matcher(query, case_sensitive, fixed_strings)?;
    let stop = begin_search();

    let collector = Collector::new(&root, max_results);
    let mut searcher = SearcherBuilder::new()
        .line_number(true)
        // A binary file is skipped rather than reported: the editor cannot render its lines, and
        // `rg` only lists a binary path with `--binary`, which the old argv never asked for.
        .binary_detection(grep_searcher::BinaryDetection::quit(b'\x00'))
        .build();

    for entry in walker(&root, Arc::clone(&stop)) {
        if stop.load(Ordering::SeqCst) {
            break;
        }
        let Ok(entry) = entry else {
            // A directory that cannot be read is skipped like `rg` skips it; the rest still counts.
            continue;
        };
        if !entry.file_type().is_some_and(|kind| kind.is_file()) {
            continue;
        }
        let path = entry.path();
        let sink = CollectingSink::new(&collector, &matcher, path, Arc::clone(&stop));
        // A file that cannot be opened is skipped for the same reason: one unreadable file must not
        // fail the whole search.
        let _ = searcher.search_path(&matcher, path, sink);
        if collector.reached_cap() {
            break;
        }
    }

    let cancelled = end_search(&stop);
    let mut matches = collector.take();
    sort_matches(&mut matches);
    let truncated = matches.len() >= max_results as usize;
    // A cancelled run reports what it had as an empty result, exactly as a killed child did: the
    // answer belongs to the query that replaced it.
    if cancelled {
        return Ok(report(Vec::new(), false));
    }
    Ok(report(matches, truncated))
}
