/** CLI entry: `npx tsx api/jobs/run-detector.ts` — run detection once. */
import { runDetection } from "./detector";

runDetection()
  .then((r) => {
    console.log(
      `Detection complete: scanned ${r.scanned} series, inserted ${r.inserted} anomalies.`,
    );
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
