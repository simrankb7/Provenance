/** Application shell: authentication state, world persistence, and page navigation. */

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { User } from 'firebase/auth';

import type { MuseumWorld, MuseumItem } from './types/world';
import { normalizeExhibitTitle } from './services/exhibitTitles';
import { isCompatible, type CreationKind } from './services/displayRules';
import { slotById } from './services/gallerySlots';
import type { Page } from './types/page';
import type { AuthMode } from './features/authentication/AuthPage';

import {
  loadLocalWorlds,
  saveLocalWorlds,
  newWorld,
  demoUserId
} from './services/museumStore';

import {
  firebaseEnabled,
  listenForUser,
  watchWorlds,
  persistWorld,
  deleteWorldRecord,
  logout
} from './services/firebase';

import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { BrandLoadingOverlay } from './components/BrandLoadingOverlay';
import { ArchiveConfirmationDialog } from './components/ArchiveConfirmationDialog';

import { LandingPage } from './features/landing/LandingPage';
import { ExhibitionPage } from './features/exhibition/ExhibitionPage';
import { MuseumPage } from './features/dashboard/MuseumPage';
import { WorldEditorPage } from './features/worlds/WorldEditorPage';
import { WorldDetailPage } from './features/worlds/WorldDetailPage';
import { ArchivePage } from './features/archive/ArchivePage';
import { AuthPage } from './features/authentication/AuthPage';
import { Explore3DPage } from './features/grand-hall/Explore3DPage';

import './styles/index.css';

type VisitorMode = 'guest' | 'demo' | 'account';

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Restore the last open world within this browser tab after a refresh. The UID in the key prevents
 * one account from restoring another account's world.
 */
const OPEN_WORLD_KEY_PREFIX = 'provenance:open-world:';

function openWorldStorageKey(uid: string): string {
  return `${OPEN_WORLD_KEY_PREFIX}${uid}`;
}

function rememberOpenWorld(uid: string | null, worldId: string): void {
  if (!uid) return;
  try {
    sessionStorage.setItem(openWorldStorageKey(uid), worldId);
  } catch {
    // Private-browsing restrictions should not prevent navigation.
  }
}

function readOpenWorld(uid: string): string | null {
  try {
    return sessionStorage.getItem(openWorldStorageKey(uid));
  } catch {
    return null;
  }
}

function forgetOpenWorld(uid: string | null): void {
  if (!uid) return;
  try {
    sessionStorage.removeItem(openWorldStorageKey(uid));
  } catch {
    // Storage is optional: navigation must keep working regardless.
  }
}

export default function App() {

  const [page, setPage] = useState<Page>('landing');

  const [visitorMode, setVisitorMode] =
    useState<VisitorMode>('guest');

  const [firebaseUser, setFirebaseUser] =
    useState<User | null>(null);

  const [authReady, setAuthReady] = useState(
    !firebaseEnabled
  );

  /**
   * Keep the branded loading screen visible until the signed-in account's first Firestore snapshot
   * has resolved navigation.
   */
  const [worldsReadyForUid, setWorldsReadyForUid] =
    useState<string | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] =
    useState<AuthMode>('signin');

  const [worlds, setWorlds] = useState<MuseumWorld[]>([]);
  const [selectedId, setSelectedId] =
    useState<string | null>(null);

  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState('');
  const [worldPendingArchive, setWorldPendingArchive] = useState<MuseumWorld | null>(null);
  const [worldPendingDeletion, setWorldPendingDeletion] = useState<MuseumWorld | null>(null);
  const [deletionInProgress, setDeletionInProgress] = useState(false);
  const [creationIntent, setCreationIntent] =
    useState<'artifact' | 'painting' | null>(null);
  const [creationRoomId, setCreationRoomId] =
    useState<string | null>(null);
  const [enteringGrandHall, setEnteringGrandHall] =
    useState(false);

  const [accountEntrance, setAccountEntrance] = useState(false);
  const [accountEntranceRevealing, setAccountEntranceRevealing] =
    useState(false);
  const accountEntranceStartedAt = useRef(0);

  const ACCOUNT_ENTRANCE_MIN_MS = 700;
  const ACCOUNT_ENTRANCE_REVEAL_MS = 600;

  const worldsRef = useRef<MuseumWorld[]>([]);

  const saveTimers = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());

  const pendingWorlds = useRef<
    Map<string, MuseumWorld>
  >(new Map());

  const visitorModeRef = useRef<VisitorMode>('guest');

  // Restore once, after Firestore has supplied this user's worlds.
  const restoredForUidRef = useRef<string | null>(null);

  const isDemo = visitorMode === 'demo';

  const userId =
    visitorMode === 'demo'
      ? demoUserId
      : visitorMode === 'account'
        ? firebaseUser?.uid ?? null
        : null;

  const userName =
    isDemo
      ? 'Dreamer'
      : firebaseUser?.displayName || 'Dreamer';

  const activeWorld =
    worlds.find(world => world.id === selectedId) ?? null;

  const setMode = (mode: VisitorMode) => {
    visitorModeRef.current = mode;
    setVisitorMode(mode);
  };


  const clearPendingSaves = () => {
    for (const timer of saveTimers.current.values()) {
      clearTimeout(timer);
    }

    saveTimers.current.clear();
    pendingWorlds.current.clear();
  };

  const replaceWorlds = (next: MuseumWorld[]) => {
    worldsRef.current = next;
    setWorlds(next);

    if (visitorModeRef.current === 'demo') {
      saveLocalWorlds(next);
    }
  };


  useEffect(() => {
    if (!firebaseEnabled) return;

    return listenForUser(user => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user) {
        /* Demo remains independent until the visitor explicitly enters their real account. */
        if (visitorModeRef.current !== 'demo') {
          visitorModeRef.current = 'account';
          setVisitorMode('account');

          // Signed-in visitors go directly to My Museum.
          setAuthOpen(false);
          setPage(previous =>
            previous === 'landing' ? 'museum' : previous
          );
        }
      } else if (
        visitorModeRef.current === 'account'
      ) {
        clearPendingSaves();
        visitorModeRef.current = 'guest';
        setVisitorMode('guest');
        setWorlds([]);
        worldsRef.current = [];
        setSelectedId(null);
        setPage('landing');
        setAuthOpen(false);
        setSaveState('');
        restoredForUidRef.current = null;
        setWorldsReadyForUid(null);
      }
    });
  }, []);


  useEffect(() => {
    clearPendingSaves();
    setSaveState('');
    setSelectedId(null);

    if (visitorMode === 'demo') {
      replaceWorlds(loadLocalWorlds());
      return;
    }

    if (
      visitorMode !== 'account' ||
      !firebaseUser
    ) {
      replaceWorlds([]);
      return;
    }

    const currentUid = firebaseUser.uid;
    setWorldsReadyForUid(null);
    replaceWorlds([]);

    const unsubscribe = watchWorlds(
      currentUid,

      incomingWorlds => {
        /* Preserve changes waiting to be saved while Firestore sends new snapshots. */
        const merged = incomingWorlds.map(world => {
          return pendingWorlds.current.get(world.id)
            ?? world;
        });

        for (
          const [id, pending]
          of pendingWorlds.current
        ) {
          if (
            !merged.some(world => world.id === id)
          ) {
            merged.unshift(pending);
          }
        }

        merged.sort(
          (a, b) => b.updatedAt - a.updatedAt
        );

        replaceWorlds(merged);

        /**
         * Authentication and world retrieval finish asynchronously. Restore only after checking the
         * world exists in this account.
         */
        if (restoredForUidRef.current !== currentUid) {
          restoredForUidRef.current = currentUid;
          const rememberedId = readOpenWorld(currentUid);
          const rememberedWorld = merged.find(
            world => world.id === rememberedId && world.status !== 'trashed'
          );

          if (rememberedWorld) {
            setSelectedId(rememberedWorld.id);
            setCreationIntent(null);
            setCreationRoomId(null);
            setAuthOpen(false);
            setPage('tour');
          } else if (rememberedId) {
            // Do not try to reopen an inaccessible or archived world.
            forgetOpenWorld(currentUid);
          }
        }

        /**
         * Publish the destination and the loaded worlds together. My Museum is never flashed during
         * refresh restoration.
         */
        setWorldsReadyForUid(currentUid);
      },

      message => {
        setError(
          'Could not load your museum: ' + message
        );
        /* Don't keep the visitor behind a permanent loading screen when Firestore reports an error. */
        setWorldsReadyForUid(currentUid);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [visitorMode, firebaseUser?.uid]);


  useEffect(() => {
    return () => {
      for (
        const timer of saveTimers.current.values()
      ) {
        clearTimeout(timer);
      }

      saveTimers.current.clear();
    };
  }, []);


  const go = (next: Page) => {
    setError('');

    if (
      next === 'landing' &&
      visitorModeRef.current !== 'guest'
    ) {
      next = 'museum';
    }

    const protectedPages: Page[] = [
      'museum',
      'create',
      'world',
      'archive',
      'tour'
    ];

    if (
      protectedPages.includes(next) &&
      visitorModeRef.current === 'guest'
    ) {
      openAuth();
      return;
    }

    // Leaving the Grand Hall is intentional: don't restore it on refresh.
    if (next !== 'tour' && visitorModeRef.current === 'account') {
      forgetOpenWorld(firebaseUser?.uid ?? null);
    }

    setAuthOpen(false);
    setPage(next);

    window.scrollTo({
      top: 0,
      behavior: 'auto'
    });
  };

  const openAuth = (
    mode: AuthMode = 'signin'
  ) => {
    if (!firebaseEnabled) {
      enterDemo();
      return;
    }

    setError('');
    setAuthMode(mode);
    setAuthOpen(true);

    window.scrollTo({
      top: 0,
      behavior: 'auto'
    });
  };

  const enterDemo = () => {
    clearPendingSaves();
    setMode('demo');
    replaceWorlds(loadLocalWorlds());
    setSelectedId(null);
    setSaveState('');
    setError('');
    setAuthOpen(false);
    setPage('museum');

    window.scrollTo(0, 0);
  };

  const authenticated = (user: User) => {
    forgetOpenWorld(user.uid);
    restoredForUidRef.current = user.uid;
    clearPendingSaves();

    accountEntranceStartedAt.current = Date.now();
    setAccountEntranceRevealing(false);
    setAccountEntrance(true);

    setFirebaseUser(user);
    setMode('account');
    setWorldsReadyForUid(null);
    setSelectedId(null);
    setError('');
    setAuthOpen(false);
    setPage('museum');

    window.scrollTo(0, 0);
  };

  const start = () => {
    if (
      visitorModeRef.current === 'account'
    ) {
      go('museum');
    } else if (
      visitorModeRef.current === 'demo'
    ) {
      go('museum');
    } else {
      openAuth('signup');
    }
  };


  const exitMuseum = async () => {
    if (
      visitorModeRef.current === 'demo'
    ) {
      clearPendingSaves();
      setMode('guest');
      replaceWorlds([]);
      setSelectedId(null);
      setPage('landing');
      setSaveState('');
      return;
    }

    if (
      visitorModeRef.current === 'account'
    ) {
      try {
        await logout();
        forgetOpenWorld(firebaseUser?.uid ?? null);
      } catch (err) {
        setError(messageFrom(err));
      }
    }
  };


  const saveWorldToAccount = async (
    uid: string,
    world: MuseumWorld
  ) => {
    try {
      await persistWorld(uid, world);

      /* Clear pending changes only if this exact version of the world finished saving. */
      if (
        pendingWorlds.current.get(world.id) === world
      ) {
        pendingWorlds.current.delete(world.id);
      }

      setSaveState('Saved to your account');
    } catch (err) {
      setSaveState('Save failed');
      setError(
        'Could not save your museum: ' +
        messageFrom(err)
      );
    }
  };


  const updateWorld = (
    id: string,
    patch: Partial<MuseumWorld>
  ) => {
    const previous =
      worldsRef.current.find(
        world => world.id === id
      );

    if (!previous) return;

    const nextCandidate: MuseumWorld = {
      ...previous,
      ...patch,
      updatedAt: Date.now()
    };
    const next: MuseumWorld = nextCandidate;

    const updatedWorlds =
      worldsRef.current.map(
        world => world.id === id ? next : world
      );

    if (!isDemo) {
      pendingWorlds.current.set(id, next);
    }

    replaceWorlds(updatedWorlds);

    if (isDemo) {
      setSaveState('Saved on this browser');
      return;
    }

    if (!userId) {
      setSaveState('Not signed in');
      return;
    }

    setSaveState('Saving…');

    const oldTimer =
      saveTimers.current.get(id);

    if (oldTimer) {
      clearTimeout(oldTimer);
    }

    const uid = userId;

    const timer = setTimeout(() => {
      saveTimers.current.delete(id);
      void saveWorldToAccount(uid, next);
    }, 850);

    saveTimers.current.set(id, timer);
  };


  const addWorld = async () => {
    if (!userId) {
      openAuth('signin');
      return;
    }

    const world = newWorld(userId);

    const updatedWorlds = [
      world,
      ...worldsRef.current
    ];

    if (!isDemo) {
      pendingWorlds.current.set(
        world.id,
        world
      );
    }

    replaceWorlds(updatedWorlds);

    /* Create the first museum collection quietly and go directly to the Grand Hall. */
    setSelectedId(world.id);
    setCreationIntent('artifact');
    setCreationRoomId(
      world.rooms[0]?.id ?? null
    );
    setEnteringGrandHall(true);
    setSaveState(
      isDemo
        ? 'Saved on this browser'
        : 'Saving…'
    );

    if (!isDemo) rememberOpenWorld(userId, world.id);
    go('tour');

    if (!isDemo) {
      await saveWorldToAccount(
        userId,
        world
      );
    }
  };

  const openWorld = (world: MuseumWorld) => {
    if (!isDemo) rememberOpenWorld(userId, world.id);
    setEnteringGrandHall(true);
    setCreationIntent(null);
    setCreationRoomId(null);
    setSelectedId(world.id);
    setSaveState('');
    go('tour');
  };

  // Short transition while the gallery mounts.
  useEffect(() => {
    if (
      !enteringGrandHall ||
      page !== 'tour'
    ) {
      return;
    }

    const timer = window.setTimeout(
      () => setEnteringGrandHall(false),
      980
    );

    return () => {
      window.clearTimeout(timer);
    };
  }, [enteringGrandHall, page]);


  // Ask for confirmation in a museum-styled dialog
  const trashWorld = (world: MuseumWorld) => {
    setWorldPendingArchive(world);
  };

  const confirmArchiveWorld = () => {
    if (!worldPendingArchive) return;
    const worldId = worldPendingArchive.id;
    setWorldPendingArchive(null);

    updateWorld(worldId, {
      status: 'trashed',
      deletedAt: Date.now()
    });

    if (page === 'world' || (page === 'tour' && selectedId === worldId)) {
      go('museum');
    }
  };

  const restoreWorld = (
    world: MuseumWorld
  ) => {
    updateWorld(world.id, {
      status: 'private',
      deletedAt: null
    });
  };

  // The Archive page requests deletion; the visitor confirms in the custom dialog.
  const permanentlyDelete = async (world: MuseumWorld): Promise<void> => {
    setWorldPendingDeletion(world);
  };

  const confirmPermanentDeletion = async (): Promise<void> => {
    const world = worldPendingDeletion;
    if (!world || deletionInProgress) return;
    setDeletionInProgress(true);

    const pendingTimer =
      saveTimers.current.get(world.id);

    if (pendingTimer) {
      clearTimeout(pendingTimer);
      saveTimers.current.delete(world.id);
    }

    pendingWorlds.current.delete(
      world.id
    );

    if (!isDemo && userId) {
      try {
        await deleteWorldRecord(
          userId,
          world.id
        );
      } catch (err) {
        setError(
          'Delete failed: ' +
          messageFrom(err)
        );
        setDeletionInProgress(false);
        return;
      }
    }

    const remaining =
      worldsRef.current.filter(
        item => item.id !== world.id
      );

    replaceWorlds(remaining);

    if (selectedId === world.id) {
      forgetOpenWorld(userId);
      setSelectedId(null);
      if (page === 'tour') go('museum');
    }
    setWorldPendingDeletion(null);
    setDeletionInProgress(false);
  };


  const addItem = (
    world: MuseumWorld,
    roomId?: string
  ) => {
    if (!isDemo) rememberOpenWorld(userId, world.id);
    setSelectedId(world.id);
    setCreationIntent('artifact');
    setCreationRoomId(
      roomId ??
      world.rooms[0]?.id ??
      null
    );
    go('tour');
  };

  // Guided artifact creation within the museum.
  const createExhibit = (
    roomId: string,
    input: {
      title: string;
      description: string;
      story: string;
      type: CreationKind;
      slotId: string;
      scale: number;
      brightness: number;
      rotation: number;
      imageUrl?: string;
      modelUrl?: string;
    }
  ) => {
    if (!activeWorld) return undefined;

    const room =
      activeWorld.rooms.find(
        r => r.id === roomId
      );

    if (!room) return undefined;

    const validSlot = slotById(
      input.slotId
    );

    if (
      !validSlot ||
      !isCompatible(
        input.type,
        validSlot.kind
      ) ||
      room.items.some(
        item => item.slotId === input.slotId
      )
    ) {
      return;
    }

    // Omit optional image fields when absent so Firestore receives valid document values.
    const newItem: MuseumItem = {
      id: crypto.randomUUID(),
      title: normalizeExhibitTitle(input.title) || 'Untitled discovery',
      description: input.description,
      story: input.story,
      displayType: input.type,
      symbol:
        input.type === 'painting'
          ? '▧'
          : input.type === 'bust'
            ? '◈'
            : '✧',
      createdAt: Date.now(),
      slotId: input.slotId,

      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      ...(input.modelUrl ? { modelUrl: input.modelUrl } : {}),

      scale: Math.min(
        1,
        Math.max(0.3, input.scale)
      ),
      brightness: Math.max(0, Math.min(3, input.brightness)),
      rotation: input.type === 'painting' ? 0 : Math.max(-Math.PI, Math.min(Math.PI, input.rotation))
    };

    updateWorld(activeWorld.id, {
      rooms: activeWorld.rooms.map(r =>
        r.id === roomId
          ? {
            ...r,
            items: [
              ...r.items,
              newItem
            ]
          }
          : r
      )
    });
    return newItem.id;
  };

  const renameGallery = (
    roomId: string,
    title: string
  ) => {
    if (
      !activeWorld ||
      !title.trim()
    ) {
      return;
    }

    updateWorld(activeWorld.id, {
      title: activeWorld.title === 'An unnamed world' ? title.trim().slice(0, 100) : activeWorld.title,
      rooms: activeWorld.rooms.map(
        room =>
          room.id === roomId
            ? {
              ...room,
              title: title.trim().slice(0, 80)
            }
            : room
      )
    });
  };

  const patchExhibit = (
    roomId: string,
    itemId: string,
    patch: Partial<MuseumItem>
  ) => {
    if (!activeWorld) return;

    const room =
      activeWorld.rooms.find(
        r => r.id === roomId
      );

    const item =
      room?.items.find(
        i => i.id === itemId
      );

    if (!room || !item) return;

    if (
      patch.slotId !== undefined
    ) {
      const destination =
        slotById(patch.slotId);

      const type =
        item.displayType ??
        (item.imageUrl
          ? 'painting'
          : 'artifact');

      if (
        !destination ||
        !isCompatible(
          type,
          destination.kind
        ) ||
        room.items.some(
          i =>
            i.id !== itemId &&
            i.slotId === patch.slotId
        )
      ) {
        return;
      }
    }

    const safePatch = {
      ...patch
    };

    if (
      typeof safePatch.scale === 'number'
    ) {
      safePatch.scale = Math.min(
        1,
        Math.max(0.3, safePatch.scale)
      );
    }

    updateWorld(activeWorld.id, {
      rooms: activeWorld.rooms.map(
        r =>
          r.id === roomId
            ? {
              ...r,
              items: r.items.map(
                i =>
                  i.id === itemId
                    ? {
                      ...i,
                      ...safePatch
                    }
                    : i
              )
            }
            : r
      )
    });
  };


  const addRoom = (
    world: MuseumWorld
  ) => {
    const roomTitle =
      window.prompt(
        'Name your next gallery:'
      );

    if (!roomTitle?.trim()) return;

    updateWorld(world.id, {
      rooms: [
        ...world.rooms,
        {
          id: crypto.randomUUID(),
          title: roomTitle
            .trim()
            .slice(0, 100),
          description:
            'Another room from a world that never existed.',
          items: []
        }
      ]
    });
  };


  const restoringAccountWorld =
    visitorMode === 'account' &&
    firebaseUser !== null &&
    worldsReadyForUid !== firebaseUser.uid;

  useEffect(() => {
    if (
      !accountEntrance ||
      accountEntranceRevealing ||
      !authReady ||
      restoringAccountWorld
    ) {
      return;
    }

    const elapsed = Date.now() - accountEntranceStartedAt.current;
    const minimum = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : ACCOUNT_ENTRANCE_MIN_MS;
    const remaining = Math.max(0, minimum - elapsed);

    const timer = window.setTimeout(() => {
      setAccountEntranceRevealing(true);
    }, remaining);

    return () => window.clearTimeout(timer);
  }, [accountEntrance, accountEntranceRevealing, authReady, restoringAccountWorld]);

  useEffect(() => {
    if (!accountEntranceRevealing) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      setAccountEntrance(false);
      setAccountEntranceRevealing(false);
    }, reducedMotion ? 0 : ACCOUNT_ENTRANCE_REVEAL_MS);

    return () => window.clearTimeout(timer);
  }, [accountEntranceRevealing]);

  if (!authReady || (restoringAccountWorld && !accountEntrance)) {
    return (
      <div className="dream-app">
        <BrandLoadingOverlay
          variant="brief"
          label={restoringAccountWorld
            ? 'Opening your collection'
            : 'Preparing your museum'}
        />
      </div>
    );
  }


  return (
    <div className="dream-app">

      {!authOpen && <Header
        page={page}
        userId={userId}
        go={go}
        start={start}
        onLogin={() => openAuth('signin')}
        onSignOut={exitMuseum}
        isDemo={isDemo}
      />}

      {error && (
        <div
          role="alert"
          className="dream-error"
        >
          {error}

          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {authOpen ? (
        <AuthPage
          initialMode={authMode}
          onAuthenticated={authenticated}
          onDemo={enterDemo}
          onBack={() => setAuthOpen(false)}
        />
      ) : (
        <>
          {page === 'landing' && (
            <LandingPage
              start={start}
              isDemo={isDemo}
              go={go}
            />
          )}

          {page === 'explore' && (
            <Explore3DPage
              go={go}
              start={start}
            />
          )}

          {page === 'tour' &&
            activeWorld && (
              <Explore3DPage
                world={activeWorld}
                go={go}
                start={start}
                onCreate={createExhibit}
                onPatch={patchExhibit}
                onRenameGallery={renameGallery}
                onRenameWorld={(title: string) => updateWorld(activeWorld.id, { title: title.trim().slice(0, 100) })}
                initialCreation={creationIntent}
                initialRoomId={creationRoomId}
                saveState={saveState}
              />
            )}

          {page === 'preview' && (
            <ExhibitionPage
              go={go}
              start={start}
            />
          )}

          {page === 'museum' && (
            <MuseumPage
              worlds={worlds}
              userName={userName}
              addWorld={addWorld}
              openWorld={openWorld}
              archiveWorld={trashWorld}
              go={go}
            />
          )}

          {page === 'create' &&
            activeWorld && (
              <WorldEditorPage
                activeWorld={activeWorld}
                updateWorld={updateWorld}
                saveState={saveState}
                go={go}
              />
            )}

          {page === 'world' &&
            activeWorld && (
              <WorldDetailPage
                activeWorld={activeWorld}
                go={go}
                trashWorld={trashWorld}
                addRoom={addRoom}
                addItem={addItem}
                updateWorld={updateWorld}
              />
            )}

          {page === 'archive' && (
            <ArchivePage
              worlds={worlds}
              restoreWorld={restoreWorld}
              permanentlyDelete={permanentlyDelete}
            />
          )}
        </>
      )}

      {enteringGrandHall &&
        page === 'tour' && (
          <BrandLoadingOverlay
            variant="brief"
            label="Entering the Grand Hall"
          />
        )}

      {accountEntrance && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            opacity: accountEntranceRevealing ? 0 : 1,
            transition: `opacity ${ACCOUNT_ENTRANCE_REVEAL_MS}ms ease-in-out`,
            pointerEvents: 'auto'
          }}
        >
          <BrandLoadingOverlay
            variant="brief"
            label="Opening your collection"
          />
        </div>
      )}

      <ArchiveConfirmationDialog
        worldTitle={worldPendingArchive?.title ?? ''}
        open={worldPendingArchive !== null}
        onCancel={() => setWorldPendingArchive(null)}
        onConfirm={confirmArchiveWorld}
      />

      <ArchiveConfirmationDialog
        variant="delete"
        worldTitle={worldPendingDeletion?.title ?? ''}
        open={worldPendingDeletion !== null}
        busy={deletionInProgress}
        onCancel={() => { if (!deletionInProgress) setWorldPendingDeletion(null); }}
        onConfirm={() => { void confirmPermanentDeletion(); }}
      />

      {!authOpen && page !== 'tour' && page !== 'explore' && <Footer
        go={go}
        userId={userId}
      />}

    </div>
  );
}
