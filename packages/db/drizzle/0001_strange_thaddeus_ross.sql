ALTER TABLE "scan_jobs" ALTER COLUMN "callback_nonce" SET DATA TYPE varchar(64);--> statement-breakpoint
ALTER TABLE "worker_callbacks" ALTER COLUMN "nonce" SET DATA TYPE varchar(64);