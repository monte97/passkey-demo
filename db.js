// Archivio in memoria: si svuota a ogni riavvio. In un'app vera sono due tabelle.
import { randomBytes, randomUUID } from 'node:crypto';

const users = new Map();       // id -> { id, username, webauthnId, active }
const credentials = new Map(); // credential id -> { id, publicKey, counter, transports, userId, backedUp, createdAt, lastUsedAt }

export function findOrCreateUser(username) {
  for (const user of users.values()) if (user.username === username) return user;
  const user = { id: randomUUID(), username, webauthnId: randomBytes(32), active: true };
  users.set(user.id, user);
  return user;
}

export function getUser(id) {
  return users.get(id);
}

export function saveCredential(credential) {
  credentials.set(credential.id, { ...credential, createdAt: new Date(), lastUsedAt: null });
}

export function getCredential(id) {
  return credentials.get(id);
}

export function updateCredential(id, changes) {
  Object.assign(credentials.get(id), changes);
}

export function credentialsOf(userId) {
  return [...credentials.values()].filter((c) => c.userId === userId);
}
