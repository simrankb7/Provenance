/** Application footer and navigation links. */

import { Sparkles, ArrowUpRight } from 'lucide-react';
import type { Page } from '../../types/page';
import { publicAsset } from '../../services/publicAsset';

type FooterProps = {
  go: (page: Page) => void;
  userId: string | null;
};

export function Footer({ go, userId }: FooterProps) {
  return (
    <footer className="dream-footer">
      <div className="dream-footer-inner">
        <div className="dream-footer-top">
          <div className="dream-footer-identity">
            <img className="dream-footer-logo" src={publicAsset('/images/logo.png')} alt="" aria-hidden="true" />
            <div>
              <strong>PROVENANCE</strong>
              <span>Museum of Things That Never Existed</span>
            </div>
          </div>
          <p>For the worlds we dream of, the objects we imagine,
            and the stories waiting to be discovered.</p>
          <Sparkles size={26} strokeWidth={1} aria-hidden="true" className="dream-footer-star" />
        </div>
        <nav className="dream-footer-nav" aria-label="Footer navigation">
          {!userId && <button type="button" onClick={() => go('landing')}>The beginning <ArrowUpRight size={13} /></button>}
          {userId && <button type="button" onClick={() => go('museum')}>My museum <ArrowUpRight size={13} /></button>}
          {userId && <button type="button" onClick={() => go('archive')}>Archive <ArrowUpRight size={13} /></button>}
        </nav>
        <div className="dream-footer-bottom">
          <span>THE UNWRITTEN IS WAITING TO BE DISCOVERED</span>
          <span>© 2026 Provenance · Created by Simran Banga</span>
        </div>
      </div>
    </footer>
  );
}
