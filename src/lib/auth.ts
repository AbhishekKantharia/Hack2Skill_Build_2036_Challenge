/**
 * Real OIDC client implementation using oidc-client-ts.
 * For the demo you can use any public OpenID Connect provider
 * (Auth0, Azure AD B2C, Keycloak, etc.).
 *
 * Replace `OIDC_CONFIG` below with your provider configuration.
 */

import { UserManager, User } from "oidc-client-ts";
import { useAppStore } from "../store/useAppStore";

const OIDC_CONFIG = {
  authority: "https://demo.identityserver.io", // example public provider
  client_id: "interactive.public", // example client id
  redirect_uri: window.location.origin + "/oidc-callback",
  post_logout_redirect_uri: window.location.origin,
  response_type: "code",
  scope: "openid profile email",
  automaticSilentRenew: true,
  loadUserInfo: true,
};

export const userManager = new UserManager(OIDC_CONFIG);

export function signIn() {
  // Initiate the login redirect
  return userManager.signinRedirect();
}

export function signOut() {
  return userManager.signoutRedirect();
}

export async function checkLogin(): Promise<User | null> {
  try {
    const user = await userManager.getUser();
    if (user && !user.expired) {
      return user;
    }
    return null;
  } catch {
    return null;
  }
}

export function setTokenInStore(user?: User) {
  const store = useAppStore.getState();
  if (user) {
    store.setToken(user.access_token!);
    store.setProfile({
      sub: user.profile.sub,
      name: user.profile.name,
      email: user.profile.email,
      role: (user.profile.roles as string[])?.[0] ?? "user",
    });
  } else {
    store.setToken(undefined);
    store.setProfile(undefined);
  }
}

export async function initAuth() {
  const user = await checkLogin();
  setTokenInStore(user);
}
