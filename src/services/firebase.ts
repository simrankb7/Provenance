/** Firebase initialization, App Check, authentication, and world storage. */

import {
  initializeApp,
  getApps,
  getApp
} from 'firebase/app';

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  updatePassword,
  type User
} from 'firebase/auth';

import {
  getFirestore,
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc
} from 'firebase/firestore';

import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  ReCaptchaEnterpriseProvider
} from 'firebase/app-check';

import type { MuseumWorld } from '../types/world';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,

  // Required for saving generated artwork.
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,

  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
};

export const firebaseEnabled = Boolean(
  import.meta.env.VITE_PUBLIC_DEMO !== 'true' &&
  config.apiKey &&
  config.projectId &&
  config.appId
);

const app = firebaseEnabled
  ? getApps().length
    ? getApp()
    : initializeApp(config)
  : null;

export { app };

export const auth = app ? getAuth(app) : null;

export const db = app ? getFirestore(app) : null;

const appCheckSiteKey =
  import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;

if (app && import.meta.env.DEV) {
  (
    self as typeof self & {
      FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
    }
  ).FIREBASE_APPCHECK_DEBUG_TOKEN = true;

  console.log(
    'Provenance: App Check debug mode enabled'
  );

  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(
      appCheckSiteKey || 'local-debug-placeholder'
    ),
    isTokenAutoRefreshEnabled: true
  });

} else if (app && appCheckSiteKey) {
  initializeAppCheck(app, {
    provider:
      import.meta.env.VITE_FIREBASE_APPCHECK_PROVIDER ===
        'enterprise'
        ? new ReCaptchaEnterpriseProvider(
          appCheckSiteKey
        )
        : new ReCaptchaV3Provider(
          appCheckSiteKey
        ),
    isTokenAutoRefreshEnabled: true
  });
}

function requireAuth() {
  if (!auth) {
    throw new Error(
      'Firebase is not configured. ' +
      'Add the VITE_FIREBASE_* values to .env.local.'
    );
  }

  return auth;
}

export function listenForUser(
  callback: (user: User | null) => void
): () => void {
  if (!auth) {
    callback(null);
    return () => { };
  }

  return onAuthStateChanged(
    auth,
    callback
  );
}

export async function googleSignIn(): Promise<User> {
  const firebaseAuth = requireAuth();

  const provider = new GoogleAuthProvider();

  const result = await signInWithPopup(
    firebaseAuth,
    provider
  );

  return result.user;
}

export async function registerWithEmail(
  username: string,
  email: string,
  password: string
): Promise<User> {
  const firebaseAuth = requireAuth();

  const cleanUsername = username.trim();
  const cleanEmail = email.trim();

  if (
    cleanUsername.length < 3 ||
    cleanUsername.length > 30
  ) {
    throw new Error(
      'Username must be between 3 and 30 characters.'
    );
  }

  if (!cleanEmail) {
    throw new Error(
      'Please enter your email address.'
    );
  }

  if (!password) {
    throw new Error(
      'Please enter a password.'
    );
  }

  const credential =
    await createUserWithEmailAndPassword(
      firebaseAuth,
      cleanEmail,
      password
    );

  const user = credential.user;

  await updateProfile(user, {
    displayName: cleanUsername
  });

  await sendEmailVerification(user);

  return user;
}

export async function emailSignIn(
  email: string,
  password: string
): Promise<User> {
  const firebaseAuth = requireAuth();

  const credential =
    await signInWithEmailAndPassword(
      firebaseAuth,
      email.trim(),
      password
    );

  return credential.user;
}

export async function resetPassword(
  email: string
): Promise<void> {
  const firebaseAuth = requireAuth();

  if (!email.trim()) {
    throw new Error(
      'Please enter your email address.'
    );
  }

  await sendPasswordResetEmail(
    firebaseAuth,
    email.trim()
  );
}

export async function resendVerificationEmail():
  Promise<void> {
  const user = requireAuth().currentUser;

  if (!user) {
    throw new Error(
      'You must be signed in to verify your email.'
    );
  }

  if (user.emailVerified) {
    return;
  }

  await sendEmailVerification(user);
}

export async function changeUsername(
  username: string
): Promise<void> {
  const user = requireAuth().currentUser;

  if (!user) {
    throw new Error(
      'You must be signed in to update your profile.'
    );
  }

  const cleanUsername = username.trim();

  if (
    cleanUsername.length < 3 ||
    cleanUsername.length > 30
  ) {
    throw new Error(
      'Username must be between 3 and 30 characters.'
    );
  }

  await updateProfile(user, {
    displayName: cleanUsername
  });
}

export async function changePassword(
  newPassword: string
): Promise<void> {
  const user = requireAuth().currentUser;

  if (!user) {
    throw new Error(
      'You must be signed in to change your password.'
    );
  }

  await updatePassword(
    user,
    newPassword
  );
}

export async function logout(): Promise<void> {
  if (auth) {
    await signOut(auth);
  }
}

export function watchWorlds(
  uid: string,
  onData: (worlds: MuseumWorld[]) => void,
  onError: (message: string) => void
): () => void {
  if (!db) {
    return () => { };
  }

  return onSnapshot(
    collection(
      db,
      'users',
      uid,
      'worlds'
    ),

    snapshot => {
      const worlds = snapshot.docs
        .map(
          document =>
            document.data() as MuseumWorld
        )
        .sort(
          (a, b) =>
            (b.updatedAt ?? 0) -
            (a.updatedAt ?? 0)
        );

      onData(worlds);
    },

    error => {
      onError(error.message);
    }
  );
}

/**
 * Firestore rejects undefined values, including those
 * nested inside rooms and exhibits.
 *
 * Remove undefined object fields while preserving
 * valid values such as 0, false and empty strings.
 */
function withoutUndefined(
  value: unknown
): unknown {
  if (Array.isArray(value)) {
    return value.map(entry =>
      entry === undefined
        ? null
        : withoutUndefined(entry)
    );
  }

  if (
    value !== null &&
    typeof value === 'object'
  ) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([, entry]) =>
            entry !== undefined
        )
        .map(
          ([key, entry]) => [
            key,
            withoutUndefined(entry)
          ]
        )
    );
  }

  return value;
}

export async function persistWorld(
  uid: string,
  world: MuseumWorld
): Promise<void> {
  if (!db) {
    throw new Error(
      'Firestore is not configured.'
    );
  }

  await setDoc(
    doc(
      db,
      'users',
      uid,
      'worlds',
      world.id
    ),
    withoutUndefined({
      ...world,
      ownerId: uid
    }) as MuseumWorld
  );
}

export async function deleteWorldRecord(
  uid: string,
  worldId: string
): Promise<void> {
  if (!db) {
    throw new Error(
      'Firestore is not configured.'
    );
  }

  await deleteDoc(
    doc(
      db,
      'users',
      uid,
      'worlds',
      worldId
    )
  );
}
