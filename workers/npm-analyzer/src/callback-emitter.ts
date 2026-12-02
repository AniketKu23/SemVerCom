import {
  signCallbackPayload,
  type WorkerCallbackPayload,
  type WorkerProgressPayload,
} from '@semvercop/shared';

async function postSignedJson(
  url: string,
  payload: unknown,
  secret: string,
  nonce: string,
  maxRetries = 3,
): Promise<void> {
  const rawBody = JSON.stringify(payload);
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const headers = signCallbackPayload(rawBody, secret, undefined, nonce);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Connection: 'close',
          'X-SemVerCop-Signature': headers.signature,
          'X-SemVerCop-Timestamp': headers.timestamp,
          'X-SemVerCop-Nonce': headers.nonce,
        },
        body: rawBody,
        signal: AbortSignal.timeout(15_000),
      });

      if (res.ok) return;
      if (res.status < 500 || attempt === maxRetries) {
        const text = await res.text().catch(() => '');
        throw new Error(`CALLBACK_HTTP_${res.status}: ${text.slice(0, 200)}`);
      }
    } catch (err) {
      if (attempt === maxRetries || (err instanceof Error && err.message.startsWith('CALLBACK_HTTP_4'))) {
        throw err;
      }
    }
    await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
  }
}

export async function emitWorkerProgress(
  callbackUrl: string,
  secret: string,
  progress: WorkerProgressPayload,
  nonce: string,
): Promise<void> {
  const progressUrl = callbackUrl.replace(/\/callback$/, '/progress');
  try {
    await postSignedJson(progressUrl, progress, secret, `${nonce}_p_${progress.status}`, 0);
  } catch {
    // Heartbeat failures should not abort primary AST analysis
  }
}

export async function emitWorkerCallback(
  callbackUrl: string,
  secret: string,
  payload: WorkerCallbackPayload,
  nonce: string,
): Promise<void> {
  await postSignedJson(callbackUrl, payload, secret, nonce, 3);
}
