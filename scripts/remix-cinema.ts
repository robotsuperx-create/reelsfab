/** Finishes a cinema job that was recorded but failed while mixing: tsx scripts/remix-cinema.ts <job id> */
import "dotenv/config";
import { resumeCinemaMix } from "../server/services/cinema";

const job = await resumeCinemaMix(process.argv[2]);
console.log(job.status, job.video ?? "", job.qc?.verdict ?? "");
process.exit(0);
