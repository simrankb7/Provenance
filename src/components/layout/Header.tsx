/** Application header and primary navigation. */

import { useEffect, useState } from 'react';
import {
  ArrowRight,
  LogOut,
  Moon
} from 'lucide-react';

import type { Page } from '../../types/page';
import { publicAsset } from '../../services/publicAsset';

type HeaderProps = {
  page: Page;
  userId: string | null;
  go: (page: Page) => void;
  start: () => void;
  onLogin: () => void;
  onSignOut: () => void | Promise<void>;
  isDemo: boolean;
};

export function Header({
  page,
  userId,
  go,
  onLogin,
  onSignOut,
  isDemo
}: HeaderProps) {
  const landing = page === 'landing' && !userId;

  const museumSelected =
    page === 'museum' ||
    page === 'world' ||
    page === 'create' ||
    page === 'tour';

  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => {
      setScrolled(window.scrollY > 60);
    };

    update();

    window.addEventListener(
      'scroll',
      update,
      { passive: true }
    );

    return () => {
      window.removeEventListener('scroll', update);
    };
  }, []);

  return (
    <header
      className={`dream-header ${landing
        ? 'dream-header-overlay'
        : 'dream-header-interior'
        } ${scrolled ? 'dream-header-scrolled' : ''}`}
    >
      <button
        type="button"
        className="dream-brand"
        onClick={() => go(userId ? 'museum' : 'landing')}
        aria-label="Museum homepage"
      >
        <img className="dream-brand-logo" src={publicAsset('/images/logo.png')} alt="" aria-hidden="true" />

        <span className="provenance-brand-copy">
          <strong>PROVENANCE</strong>
          <small>MUSEUM OF THINGS THAT NEVER EXISTED</small>
        </span>
      </button>

      <nav aria-label="Main navigation">
        {!userId && (
          <button
            type="button"
            className={landing ? 'active' : ''}
            aria-current={landing ? 'page' : undefined}
            onClick={() => go('landing')}
          >
            The beginning
          </button>
        )}

        {userId && (
          <>
            <button
              type="button"
              className={
                museumSelected ? 'active' : ''
              }
              aria-current={
                museumSelected
                  ? 'page'
                  : undefined
              }
              onClick={() => go('museum')}
            >
              My museum
            </button>

            <button
              type="button"
              className={
                page === 'archive' ? 'active' : ''
              }
              aria-current={
                page === 'archive'
                  ? 'page'
                  : undefined
              }
              onClick={() => go('archive')}
            >
              Archive
            </button>
          </>
        )}
      </nav>

      {userId ? (
        <button
          type="button"
          className="dream-outline dream-header-action"
          onClick={() => {
            void onSignOut();
          }}
        >
          {isDemo
            ? <Moon size={15} />
            : <LogOut size={15} />}

          {isDemo ? 'Exit demo' : 'Sign out'}
        </button>
      ) : (
        <button
          type="button"
          className="dream-outline dream-header-action"
          onClick={onLogin}
        >
          {import.meta.env.VITE_PUBLIC_DEMO === 'true' ? 'Explore demo' : 'Log in'}
          <ArrowRight size={16} />
        </button>
      )}
    </header>
  );
}
