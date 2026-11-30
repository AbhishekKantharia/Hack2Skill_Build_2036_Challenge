/**
 * OIDC client (oidc-client-ts) + demo identity fallback.
 *
 * Enabled by default (VITE_OIDC_ENABLED !== "false"). Configure the provider
 * via VITE_OIDC_AUTHORITY / VITE_OIDC_CLIENT_ID / VITE_OIDC_REDIRECT_URI.
 * If the provider is unreachable, the UI's "Continue in demo mode" action
 * (applyDemoIdentity) keeps the demonstration fully driveable.
 */

import { UserManager, User } from 'oidc-client-ts';
import { useAppStore, normalizeRole } from '../store/useAppStore';
import { OFFICERS } from '../data/sample';
import { makeAuditEntry } from './audit';

const env = import.meta.env;

function recordSignIn(name: string, role: string, method: string) {
  const s = useAppStore.getState();
  const prev = s.audit[s.audit.length - 1];
  const entry = makeAuditEntry(prev, {
    actorType: 'human',
    actorId: 'AUTH',
    actorName: name,
    category: 'human',
    action: 'Officer signed in',
    detail: `${name} authenticated via ${method}. Role resolved to ${role}.`,
    meta: { method, role },
  });
  useAppStore.setState({ audit: [...s.audit, entry] });
}

export function isOidcEnabled(): boolean {
  return String(env.VITE_OIDC_ENABLED ?? 'true').toLowerCase() !== 'false';
}

const auth0Domain = env.VITE_AUTH0_DOMAIN;
const authority =
  env.VITE_OIDC_AUTHORITY || (auth0Domain ? `https://${auth0Domain}` : 'https://demo.identityserver.io');

const OIDC_CONFIG = {
  authority,
  client_id: env.VITE_OIDC_CLIENT_ID || env.VITE_AUTH0_CLIENT_ID || 'interactive.public',
  redirect_uri: env.VITE_OIDC_REDIRECT_URI || window.location.origin + '/oidc-callback',
  post_logout_redirect_uri: window.location.origin,
  response_type: 'code',
  scope: 'openid profile email',
  automaticSilentRenew: false,
  loadUserInfo: false,
};

export const userManager = new UserManager(OIDC_CONFIG);

export function signIn() {
  return userManager.signinRedirect();
}

export function signOut() {
  return userManager.signoutRedirect();
}

export async function checkLogin(): Promise<User | null> {
  try {
    const user = await userManager.getUser();
    if (user && !user.expired) return user;
    return null;
  } catch {
    return null;
  }
}

export function setTokenInStore(user?: User) {
  if (!user) return; // boot with no OIDC session must not clear a persisted session
  const store = useAppStore.getState();
  const wasAuthed = store.isAuthenticated();
  const role = normalizeRole((user.profile.roles as string[] | undefined)?.[0]);
  const name = user.profile.name ?? user.profile.sub;
  store.setToken(user.access_token);
  store.setProfile({ sub: user.profile.sub, name, email: user.profile.email ?? '', role });
  if (!wasAuthed) recordSignIn(name, role, 'OIDC');
}

/** Clearly-labelled simulation identity so the demo is never blocked by the IdP. */
export function applyDemoIdentity() {
  const store = useAppStore.getState();
  const wasAuthed = store.isAuthenticated();
  const o = OFFICERS.primary;
  store.setToken('demo-session');
  store.setProfile({ sub: 'demo', name: o.name, email: o.email, role: o.role });
  store.setAuthReady(true);
  if (!wasAuthed) recordSignIn(o.name, o.role, 'demo');
}

export async function initAuth() {
  if (!isOidcEnabled()) {
    applyDemoIdentity();
    return;
  }
  const user = await checkLogin();
  setTokenInStore(user ?? undefined);
  useAppStore.getState().setAuthReady(true);
}