import type { Pool } from "pg";
import { HYBRID_SCORECARD, SAMPLE_DESCRIPTIONS, SAMPLE_SCORECARDS } from "./scorecard-examples";

/** Fill in example scorecards (and richer sample-workout descriptions) where none exist yet. Never overwrites. */
export async function applyScorecardExamples(pool: Pool) {
  // GRAFT Hybrid course — every GRAFT Hybrid event
  await pool.query(
    `update workouts set scorecard = $1::jsonb, scorecard_status = 'READY', scorecard_source = 'example', scorecard_updated_at = now()
     where scorecard is null and name = 'GRAFT Hybrid' and event_id in (select e.id from events e join series s on s.id = e.series_id where s.slug = 'graft-hybrid')`,
    [JSON.stringify(HYBRID_SCORECARD)],
  );
  // Sample (demo) events
  for (const [name, d] of Object.entries(SAMPLE_DESCRIPTIONS)) {
    await pool.query(`update workouts set description = $1 where name = $2 and description = $3 and event_id in (select id from events where is_demo)`, [d.text, name, d.old]);
  }
  for (const [name, sc] of Object.entries(SAMPLE_SCORECARDS)) {
    await pool.query(
      `update workouts set scorecard = $1::jsonb, scorecard_status = 'READY', scorecard_source = 'example', scorecard_updated_at = now()
       where scorecard is null and name = $2 and event_id in (select id from events where is_demo)`,
      [JSON.stringify(sc), name],
    );
  }
}
