import * as oidc from 'openid-client';

const issuer = new URL('https://accounts.google.com');
export const googleCallbackPath = '/auth/google/callback';

export function createGoogleAuth({ origin, clientID, clientSecret, fetcher } = {}) {
  const url = origin && URL.parse(origin);
  const loopback = url?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
    (url.protocol !== 'https:' && !loopback) || !clientID?.trim() || !clientSecret?.trim()) {
    throw new Error('Google sign-in requires a trusted PUBLIC_ORIGIN, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  }
  const redirect = new URL(googleCallbackPath, url);
  let discovery;
  const discover = () => discovery ??= oidc.discovery(issuer, clientID.trim(),
    { id_token_signed_response_alg: 'RS256' }, oidc.ClientSecretPost(clientSecret.trim()), {
      timeout: 8,
      execute: [oidc.enableNonRepudiationChecks],
      ...(fetcher ? { [oidc.customFetch]: fetcher } : {}),
    }).catch((error) => { discovery = undefined; throw error; });

  return {
    async start(state) {
      const config = await discover();
      const verifier = oidc.randomPKCECodeVerifier();
      const nonce = oidc.randomNonce();
      const authorization = oidc.buildAuthorizationUrl(config, {
        redirect_uri: redirect.href, response_type: 'code', scope: 'openid', state, nonce,
        code_challenge_method: 'S256', code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        prompt: 'select_account',
      });
      return { url: authorization.href, nonce, verifier };
    },
    async finish(query, { state, nonce, verifier }) {
      const callback = new URL(redirect);
      callback.search = query;
      const tokens = await oidc.authorizationCodeGrant(await discover(), callback, {
        expectedState: state, expectedNonce: nonce, pkceCodeVerifier: verifier, idTokenExpected: true,
      });
      const subject = tokens.claims()?.sub;
      if (typeof subject !== 'string' || !subject || subject.length > 255) throw new Error('Invalid Google subject');
      return subject;
    },
  };
}

export function googleAuthFromEnv(env) {
  if (env.GOOGLE_LOGIN_ENABLED !== '1') return undefined;
  return createGoogleAuth({
    origin: env.PUBLIC_ORIGIN, clientID: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET,
  });
}
