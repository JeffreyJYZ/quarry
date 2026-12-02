#![allow(unused_imports)]

use super::*;

/// ctest prints this when a `-R` filter matched nothing and still exits zero.
pub const NO_TESTS_MARKER: &str = "No tests were found";

/// Parses `ctest -N` output into test names.
///
/// A test line is `Test #N: <name>` with any indentation. The `Test project …` header, the
/// `Total Tests: N` footer and blank lines carry no colon after a numbered test and are skipped.
/// Some ctest versions pad a name with a run of dots; that padding is removed only when it trails
/// the name, so a name containing dots (`Suite.Case`) survives.
pub fn parse_list(text: &str) -> Vec<String> {
    let mut names = Vec::new();
    for line in text.lines() {
        let line = line.trim_end_matches('\r').trim();
        let Some(rest) = line.strip_prefix("Test #") else {
            continue;
        };
        let Some((number, name)) = rest.split_once(':') else {
            continue;
        };
        if number.trim().is_empty() || !number.trim().chars().all(|ch| ch.is_ascii_digit()) {
            continue;
        }
        let name = trim_dots(name.trim());
        if !name.is_empty() {
            names.push(name.to_string());
        }
    }
    names
}

/// Drops ctest's trailing `... Passed` padding, never dots inside a name.
fn trim_dots(name: &str) -> &str {
    for (index, _) in name.match_indices(" ...") {
        if name[index..].chars().all(|ch| ch == '.' || ch == ' ') {
            return name[..index].trim_end();
        }
    }
    name
}

/// An anchored CMake regex that matches exactly one name, including regex metacharacters in it.
pub fn regex_for(name: &str) -> String {
    let mut out = String::with_capacity(name.len() + 2);
    out.push('^');
    for ch in name.chars() {
        if matches!(
            ch,
            '.' | '+' | '*' | '?' | '(' | ')' | '|' | '[' | ']' | '{' | '}' | '^' | '$' | '\\'
        ) {
            out.push('\\');
        }
        out.push(ch);
    }
    out.push('$');
    out
}
