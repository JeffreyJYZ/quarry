mod atomic_write;
mod bookmarks;
mod build_task;
mod dap;
mod dock;
mod extensions;
mod files;
mod format;
mod git;
mod ignore;
mod launch;
mod lifecycle;
mod logging;
mod lsp;
mod menu;
mod new_project;
mod processes;
mod project;
/// The plan a project would run, printed by `src/bin/quarry-plan.rs` for the parity probe.
pub mod project_plan;
mod protocol_pipe;
mod pty;
mod resolve;
mod run_config;
mod run_task;
mod search;
mod settings;
mod shutdown;
mod teardown;
/// The test dock's discovery and single-case run, printed by `examples/quarry-tests.rs` for the
/// parity probe.
pub mod test_plan;
#[cfg(test)]
pub mod test_support;
mod test_task;
mod toolchain;
mod types;
mod watch;
mod windows;
mod workspace;

#[tauri::command]
fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

mod startup;
pub use startup::*;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // First, so a panic anywhere below is already in the log file.
    logging::install();
    let _start = process_start();
    if startup_enabled() {
        eprintln!("quarry startup: process-start (enabled by QUARRY_STARTUP/ debug build)");
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(lsp::LspState::default())
        .manage(dap::DapState::default())
        .manage(run_task::RunState::default())
        .manage(build_task::BuildState::default())
        .manage(pty::PtyState::default())
        .manage(watch::WatchState::default())
        .invoke_handler(tauri::generate_handler![
            version,
            windows::new_window,
            startup_ms,
            logging::log_ui_error,
            logging::log_path,
            toolchain::toolchains,
            project::open_project,
            workspace::list_dir,
            workspace::read_text_file,
            workspace::write_text_file,
            lsp::start_lsp,
            lsp::stop_lsp,
            lsp::lsp_open_document,
            lsp::lsp_change_document,
            lsp::lsp_close_document,
            lsp::lsp_watched_files,
            lsp::lsp_did_save,
            lsp::lsp_hover,
            lsp::lsp_definition,
            lsp::lsp_references,
            lsp::lsp_implementation,
            lsp::lsp_type_definition,
            lsp::lsp_completion,
            lsp::lsp_symbols,
            lsp::lsp_workspace_symbols,
            lsp::lsp_rename,
            lsp::lsp_code_actions,
            lsp::lsp_execute_command,
            lsp::lsp_signature_help,
            lsp::lsp_semantic_tokens,
            lsp::lsp_inlay_hints,
            lsp::lsp_call_hierarchy_prepare,
            lsp::lsp_call_hierarchy_calls,
            lsp::lsp_document_highlights,
            lsp::lsp_prepare_type_hierarchy,
            lsp::lsp_type_hierarchy,
            build_task::build_project,
            build_task::stop_build,
            format::format_document,
            format::formatter_for,
            search::search_project,
            search::cancel_search,
            search::replace_project,
            dap::dap_launch,
            dap::dap_attach,
            dap::dap_configuration_done,
            dap::dap_set_breakpoints,
            dap::dap_set_breakpoints_ex,
            dap::dap_continue,
            dap::dap_step,
            dap::dap_threads,
            dap::dap_stack_trace,
            dap::dap_scopes,
            dap::dap_variables,
            dap::dap_set_variable,
            dap::dap_evaluate,
            dap::dap_read_memory,
            dap::dap_write_memory,
            dap::dap_disassemble,
            dap::dap_data_breakpoint_info,
            dap::dap_set_data_breakpoints,
            dap::dap_set_exception_breakpoints,
            dap::dap_exception_filters,
            dap::dap_stop,
            dap::dap_restart,
            run_config::read_launch_config,
            run_config::write_launch_config,
            run_config::resolve_launch_config,
            run_task::run_program,
            run_task::run_stdin,
            run_task::stop_program,
            launch::default_launch_config,
            launch::list_run_targets,
            launch::resolve_run_target,
            launch::program_exists,
            test_task::list_tests,
            test_task::run_test,
            settings::read_settings,
            settings::write_settings,
            settings::read_window_sessions,
            settings::read_window_session,
            settings::write_window_session,
            settings::forget_window_session,
            bookmarks::list_bookmarks,
            bookmarks::toggle_bookmark,
            bookmarks::clear_bookmarks,
            settings::remember_root,
            settings::read_project_settings,
            settings::write_project_settings,
            new_project::create_project,
            new_project::init_project,
            git::git_status,
            git::git_file_diff,
            git::git_stage,
            git::git_unstage,
            git::git_commit,
            git::git_branches,
            git::git_checkout,
            git::git_log,
            git::git_commit_diff,
            git::git_blame,
            git::git_discard,
            git::git_amend,
            git::git_stage_hunk,
            git::git_unstage_hunk,
            files::list_files,
            watch::watch_start,
            watch::watch_stop,
            files::create_file,
            files::create_dir,
            files::rename_path,
            files::delete_path,
            processes::list_processes,
            pty::pty_open,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_close
        ])
        .on_menu_event(|app, event| {
            menu::on_menu_event(app, event);
        })
        .setup(|app| {
            let menu = menu::build_menu(app.handle())?;
            app.set_menu(menu)?;
            dock::install_for(app.handle());
            // Every launch reopens the whole set, not only an update restart: the kind of start is
            // not something the app can tell apart, and a restore that depends on it would forget a
            // window on the launch that happened to be a plain reopen.
            let failures = windows::restore_windows(app.handle());
            windows::reveal_main(app.handle());
            for failure in &failures {
                eprintln!("quarry window restore: {failure}");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the application")
        .run(lifecycle::on_run_event);
}
