#![allow(unused_imports)]

use super::*;
use grep_regex::RegexMatcher;
use grep_regex::RegexMatcherBuilder;

/// The pattern is compiled once and shared by every file the walk reaches.
///
/// `case_sensitive` mirrors `rg --case-sensitive`; otherwise the matcher is smart-case, which is
/// what `rg` does by default: a pattern with no uppercase letter matches case-insensitively, and one
/// that carries capital letters matches exactly.
pub fn build_matcher(
    query: &str,
    case_sensitive: bool,
    fixed_strings: bool,
) -> Result<RegexMatcher, String> {
    let mut builder = RegexMatcherBuilder::new();
    builder
        // `--case-sensitive` is exact matching. Otherwise smart case, which is `rg`'s default: a
        // pattern with no uppercase letter matches either case, and one that carries capitals
        // matches exactly.
        .case_insensitive(false)
        .case_smart(!case_sensitive)
        .fixed_strings(fixed_strings)
        .multi_line(false);
    builder
        .build(query)
        .map_err(|error| format!("invalid search pattern: {error}"))
}

/// `rg --smart-case`: a pattern with an uppercase literal matches exactly, one without matches
/// either case. Search applies it through `case_smart`; replace, which compiles with the `regex`
/// crate so it can expand captures in the replacement, must derive the same flag or it rewrites
/// files the search never listed.
pub fn smart_case_insensitive(query: &str, case_sensitive: bool) -> bool {
    !case_sensitive && !query.chars().any(char::is_uppercase)
}
