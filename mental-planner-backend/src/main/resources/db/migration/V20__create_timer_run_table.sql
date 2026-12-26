-- One row per Run (a Stopwatch run or a Focus session), so the server knows how much of it has
-- been counted and every device can see the current one. See docs/adr/0003-server-tracked-runs.md.
-- Rows are kept once the Run is over, so that hearing about it again changes nothing.
CREATE TABLE timer_run (
    id BIGSERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    run_key VARCHAR(64) NOT NULL,
    source VARCHAR(10) NOT NULL,
    task_id BIGINT REFERENCES task(id) ON DELETE SET NULL,
    length_minutes INTEGER,
    entry_date DATE NOT NULL,
    started_at TIMESTAMPTZ(6) NOT NULL,
    running_since TIMESTAMPTZ(6),
    seconds INTEGER NOT NULL,
    changed_at TIMESTAMPTZ(6) NOT NULL,
    ended_at TIMESTAMPTZ(6),
    counted_minutes INTEGER NOT NULL,
    entry_id BIGINT REFERENCES task_time_entry(id) ON DELETE SET NULL,
    revision INTEGER NOT NULL,
    UNIQUE (user_id, run_key)
);

CREATE INDEX idx_timer_run_current ON timer_run(user_id) WHERE ended_at IS NULL;
CREATE INDEX idx_timer_run_task_id ON timer_run(task_id);
CREATE INDEX idx_timer_run_entry_id ON timer_run(entry_id);
