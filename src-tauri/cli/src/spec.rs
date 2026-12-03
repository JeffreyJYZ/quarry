//! The user-facing `file:line` spelling, kept separate from filesystem checks.

/// One path argument, with an optional one-based line.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PathSpec {
    pub path: String,
    pub line: Option<u32>,
}

/// Split a trailing `:N`, but only when `N` is a positive decimal number.
///
/// A Windows drive (`C:\\src\\a.cpp`) and a filename with a colon are left alone. An existing file
/// whose name really ends in `:42` should be passed whole; the caller does that check before calling
/// this parser.
pub fn split_spec(input: &str) -> Result<PathSpec, String> {
    if input.is_empty() {
        return Err("empty path".to_string());
    }
    if let Some((head, tail)) = input.rsplit_once(':')
        && !head.is_empty()
        && !tail.is_empty()
        && tail.bytes().all(|byte| byte.is_ascii_digit())
    {
        let line = tail
            .parse::<u32>()
            .map_err(|_| format!("line number is too large: {tail}"))?;
        if line == 0 {
            return Err("line number must be positive".to_string());
        }
        return Ok(PathSpec {
            path: head.to_string(),
            line: Some(line),
        });
    }
    Ok(PathSpec {
        path: input.to_string(),
        line: None,
    })
}
