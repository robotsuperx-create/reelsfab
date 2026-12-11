/** Finishes a cinema job that was recorded but failed while mixing: tsx scripts/remix-cinema.ts <job id> [episode.json] */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resumeCinemaMix } from "../server/services/cinema";

const file = process.argv[3];
const job = await resumeCinemaMix(process.argv[2], null, file ? JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")) : undefined);
console.log(job.status, job.video ?? "", job.qc?.verdict ?? "");
process.exit(0);
