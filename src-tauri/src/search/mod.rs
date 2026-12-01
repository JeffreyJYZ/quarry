//! Project-wide text search.
//!
//! The search runs in-process on the same code `rg` is built from: `ignore` walks the tree with
//! gitignore and hidden-file rules, `grep-searcher` reads each file, `grep-regex` matches. Nothing is
//! spawned and nothing is looked up on `PATH`, so a machine without ripgrep installed searches the
//! same as one with it. `target/`, `node_modules/` and friends are pruned by the walk, so a build
//! tree cannot flood the result list.

#![allow(unused_imports)]
pub(crate) use crate::ignore;
pub(crate) use crate::types::{SearchMatch, SearchReport};
pub use std::fs;
pub use std::path::{Path, PathBuf};
pub use std::sync::Arc;
pub use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
pub use std::time::Instant;

mod default_max_results;
pub use default_max_results::*;

mod cancel;
pub use cancel::*;

mod search_core;
pub use search_core::*;

mod matcher;
pub use matcher::*;

mod walk;
pub use walk::*;

mod sink;
pub use sink::*;

mod paths;
pub use paths::*;

mod replace_text;
pub(crate) use replace_text::*;

mod tests_1;
pub use tests_1::*;

mod tests_2;
pub use tests_2::*;

mod tests_3;
pub use tests_3::*;

mod tests_4;
pub use tests_4::*;

mod tests_5;
pub use tests_5::*;

mod tests_6;
pub use tests_6::*;
