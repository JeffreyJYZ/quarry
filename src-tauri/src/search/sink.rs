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
        // Multi-line search is off, so a match is exactly one line: no terminator, one reported
        // line, and the column of the first match in it.
        let bytes = strip_terminator(mat.bytes());
        let column = first_column(self.matcher, bytes);
        let text = String::from_utf8_lossy(bytes).into_owned();

        let mut slots = self
            .collector
            .matches
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        slots.push(SearchMatch {
            path: reported,
            line,
            column,
            text,
        });
        Ok(slots.len() < self.collector.max_results as usize)
    }
}

/// 1-based byte column of the first match on the line; a line the matcher cannot place reports 1,
/// which is what the previous parser fell back to for a record with no submatch.
pub fn first_column(matcher: &RegexMatcher, line: &[u8]) -> u32 {
    match matcher.find(line) {
        Ok(Some(found)) => u32::try_from(found.start())
            .unwrap_or(u32::MAX)
            .saturating_add(1),
        _ => 1,
    }
}

/// `grep-searcher` reports the match with its terminator; the UI renders the line itself.
pub fn strip_terminator(bytes: &[u8]) -> &[u8] {
    let mut end = bytes.len();
    if end > 0 && bytes[end - 1] == b'\n' {
        end -= 1;
    }
    if end > 0 && bytes[end - 1] == b'\r' {
        end -= 1;
    }
    &bytes[..end]
}
