/** Finishes a cinema job whose last stage (check + publish package) was cut off: tsx scripts/finish-cinema.ts <job id> */
import "dotenv/config";
import { resumeCinemaReview } from "../server/services/cinema";

const job = await resumeCinemaReview(process.argv[2]);
console.log(job.status, job.qc?.verdict ?? "", job.package?.title ?? "");
process.exit(0);
