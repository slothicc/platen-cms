mod create_user;
mod inspire;

use laravel::schedule::{self, Schedule};

use crate::actions::locking;

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();

    schedule.call(locking::sweep).every_minute();
    schedule.command("workflow:recover").every_five_minutes();
    schedule.command("workflow:prune").daily();
}
