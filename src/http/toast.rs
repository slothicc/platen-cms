use laravel::inertia;
use serde::Serialize;

/// A one-time notification shown by the admin's toaster after the next page loads.
#[derive(Debug, Serialize)]
pub struct Toast {
    pub kind: ToastKind,
    pub message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ToastKind {
    Success,
    Error,
    Info,
}

pub fn success(message: impl Into<String>) -> laravel::Result<()> {
    flash(ToastKind::Success, message)
}

pub fn info(message: impl Into<String>) -> laravel::Result<()> {
    flash(ToastKind::Info, message)
}

fn flash(kind: ToastKind, message: impl Into<String>) -> laravel::Result<()> {
    inertia::flash(
        "toast",
        Toast {
            kind,
            message: message.into(),
        },
    )
}
