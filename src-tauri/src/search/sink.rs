#![allow(unused_imports)]

use super::*;
use grep_matcher::Matcher;
use grep_regex::RegexMatcher;
use grep_searcher::SinkMatch;
use std::sync::Mutex;

/// Everything one search run needs to fill a report: the collected matches, the cap, the root the
/// paths are reported against, and the matcher the columns come from.
pub struct Collector<'a> {
    pub matches: Mutex<Vec<SearchMatch>>,
    pub root: &'a Path,
    pub max_results: u32,
}

impl<'a> Collector<'a> {
    pub fn new(root: &'a Path, max_results: u32) -> Self {
        Self {
            matches: Mutex::new(Vec::new()),
            root,
            max_results,
        }
    }

    /// The cap is reached exactly when the vec holds that many, which is also how the report decides
    /// `truncated`.
    pub fn reached_cap(&self) -> bool {
        let slots = self
            .matches
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        slots.len() >= self.max_results as usize
    }

    pub fn take(self) -> Vec<SearchMatch> {
        self.matches
            .into_inner()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// Collects matches from one file. The searcher pushes every matching line here, so the cap and the
/// cancel flag are checked per line rather than per file.
pub struct CollectingSink<'a> {
    pub collector: &'a Collector<'a>,
    pub matcher: &'a RegexMatcher,
    pub path: &'a Path,
    pub stop: Arc<AtomicBool>,
}

impl<'a> CollectingSink<'a> {
    pub fn new(
        collector: &'a Collector<'a>,
        matcher: &'a RegexMatcher,
        path: &'a Path,
        stop: Arc<AtomicBool>,
    ) -> Self {
        Self {
            collector,
            matcher,
            path,
            stop,
        }
    }
}

impl<'a> grep_searcher::Sink for CollectingSink<'a> {
    type Error = std::io::Error;

    fn matched(
        &mut self,
        _searcher: &grep_searcher::Searcher,
        mat: &SinkMatch<'_>,
    ) -> Result<bool, std::io::Error> {
        if self.stop.load(Ordering::SeqCst) {
            return Ok(false);
        }
        let line = u32::try_from(mat.line_number().unwrap_or(1)).unwrap_or(u32::MAX);
        let reported = absolute_match_path(self.path, self.collector.root);
        // Multi-line search is off, so every match is on one line. The sink is called once per
        // matching line; `match_columns` expands that into one row per occurrence, as before.
        let bytes = strip_terminator(mat.bytes());
        let columns = match_columns(self.matcher, bytes);
        let text = String::from_utf8_lossy(bytes).into_owned();

        let mut slots = self
            .collector
            .matches
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        for column in columns {
            slots.push(SearchMatch {
                path: reported.clone(),
                line,
                column,
                text: text.clone(),
            });
            if slots.len() >= self.collector.max_results as usize {
                return Ok(false);
            }
        }
        Ok(slots.len() < self.collector.max_results as usize)
    }
}

/// One row per occurrence, as `rg --json` emitted one record per submatch. `grep-searcher` calls
/// the sink once per matching line, so every submatch start on that line has to be collected here.
/// A line the matcher cannot place reports column 1, the old parser's fallback for no submatch.
pub fn match_columns(matcher: &RegexMatcher, line: &[u8]) -> Vec<u32> {
    let mut columns = Vec::new();
    let _ = matcher.find_iter(line, |found| {
        if let Ok(start) = u32::try_from(found.start()) {
            columns.push(start.saturating_add(1));
        }
        true
    });
    if columns.is_empty() {
        columns.push(1);
    }
    columns
}

/// `grep-searcher` reports the match with its terminator; the UI renders the line itself. Only a
/// newline and the `\r` that belongs to it are removed: the old JSON parser kept a bare `\r` in
/// `lines.text`, and a line text must not change with the transport.
pub fn strip_terminator(bytes: &[u8]) -> &[u8] {
    let mut end = bytes.len();
    if end > 0 && bytes[end - 1] == b'\n' {
        end -= 1;
        if end > 0 && bytes[end - 1] == b'\r' {
            end -= 1;
        }
    }
    &bytes[..end]
}
