use laravel::prelude::*;
use laravel::queue::Queueable;
use laravel::workflow::{Run, Token, workflow};

use crate::actions::locking;

/// Waits for the editor to answer someone's request for their document, and closes the request if they
/// don't answer in time. The answer itself is applied as it's given, so both sides see it straight away.
#[derive(Queueable)]
pub struct LockTakeover {
    pub request_id: u64,
}

pub fn answered(request_id: u64) -> Token<()> {
    Token::new(format!("lock-requests.{request_id}.answered"))
}

#[workflow(name = "locking.takeover")]
impl LockTakeover {
    async fn handle(self, run: &Run) -> laravel::Result<()> {
        let answer = run.wait_for(answered(self.request_id)).timeout(60.seconds()).await?;

        if answer.is_none() {
            run.step("expire the request", locking::expire(self.request_id)).await?;
        }

        Ok(())
    }
}
