import {
  createApiTokenRecord,
  listApiTokensForWorkspace,
  revokeApiTokenById,
  type SemVerCopDb,
} from '@semvercop/db';
import crypto from 'node:crypto';
import { sha256Hex } from '../../lib/auth';

export async function issueWorkspaceApiToken(
  db: SemVerCopDb,
  input: {
    workspaceId: string;
    name: string;
    scopes: string[];
  },
) {
  const plaintext = `svc_live_${crypto.randomBytes(24).toString('base64url')}`;
  const tokenHash = sha256Hex(plaintext);
  const tokenPrefix = plaintext.slice(0, 14);

  const created = await createApiTokenRecord(db, {
    workspaceId: input.workspaceId,
    name: input.name,
    tokenPrefix,
    tokenHash,
    scopes: input.scopes,
  });

  if (!created) throw new Error('Failed to create API token');

  return {
    token: {
      id: created.id,
      name: created.name,
      tokenPrefix: created.tokenPrefix,
      scopes: created.scopes,
      createdAt: created.createdAt.toISOString(),
    },
    plaintextOnce: plaintext,
  };
}

export async function listWorkspaceTokens(db: SemVerCopDb, workspaceId: string) {
  return listApiTokensForWorkspace(db, workspaceId);
}

export async function revokeWorkspaceToken(
  db: SemVerCopDb,
  tokenId: string,
  workspaceId: string,
) {
  return revokeApiTokenById(db, tokenId, workspaceId);
}
