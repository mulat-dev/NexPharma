import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DownloadSimple,
  DeviceMobile,
  Desktop,
  Export,
  PlusSquare,
  X,
} from '@phosphor-icons/react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
  onAction?: () => void;
}

export function PWAInstallButton({
  variant = 'sidebar',
  onAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Header button appears cleanly when the browser supports direct 1-click install
  if (variant === 'header' && !isInstallable) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onAction?.();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install NexPharma app"
          title="Install NexPharma on this device"
          className="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-lg border border-primary/30 bg-primary-container text-primary hover:bg-primary hover:text-on-primary transition-colors text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <DownloadSimple className="w-4 h-4 shrink-0" weight="bold" aria-hidden="true" />
          <span className="hidden sm:inline">Install App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-primary/25 bg-primary-container/60 text-primary hover:bg-primary hover:text-on-primary transition-colors text-xs font-semibold"
        >
          <DownloadSimple className="w-4 h-4 shrink-0" weight="bold" aria-hidden="true" />
          <span>{isInstallable ? 'Install NexPharma App' : 'Install on Mobile or PC'}</span>
        </button>
      )}

      {showGuide && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-install-guide-title"
            >
              <div
                className="absolute inset-0 bg-[#172B27]/45 backdrop-blur-[1px]"
                onClick={() => setShowGuide(false)}
                aria-hidden="true"
              />
              <div className="relative z-10 w-full max-w-sm rounded-2xl bg-light-surface border border-light-outline-variant shadow-2xl p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
                      {isIOS ? (
                        <DeviceMobile className="w-5 h-5" weight="duotone" aria-hidden="true" />
                      ) : (
                        <Desktop className="w-5 h-5" weight="duotone" aria-hidden="true" />
                      )}
                    </span>
                    <div>
                      <h3
                        id="pwa-install-guide-title"
                        className="text-sm font-semibold text-light-on-surface"
                      >
                        Install NexPharma
                      </h3>
                      <p className="text-xs text-light-on-surface-variant">
                        Run full-screen like a native app
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGuide(false)}
                    aria-label="Close install instructions"
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
                  >
                    <X className="w-4 h-4" weight="bold" aria-hidden="true" />
                  </button>
                </div>

                {isIOS ? (
                  <ol className="flex flex-col gap-2.5 text-xs text-light-on-surface leading-relaxed">
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                      <Export className="w-4 h-4 text-primary shrink-0 mt-0.5" weight="bold" aria-hidden="true" />
                      <span>
                        1. Open this app in <strong>Safari</strong> and tap the <strong>Share</strong> button.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                      <PlusSquare className="w-4 h-4 text-primary shrink-0 mt-0.5" weight="bold" aria-hidden="true" />
                      <span>
                        2. Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
                      </span>
                    </li>
                  </ol>
                ) : (
                  <div className="flex flex-col gap-2.5 text-xs text-light-on-surface leading-relaxed">
                    <div className="p-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                      <p className="font-semibold text-light-on-surface mb-1 flex items-center gap-1.5">
                        <Desktop className="w-4 h-4 text-primary" aria-hidden="true" />
                        On PC (Chrome / Edge)
                      </p>
                      <p className="text-light-on-surface-variant">
                        Open the app in its own browser tab, then click the <strong>Install</strong> icon inside the right edge of the address bar (or menu &rarr; <strong>Install NexPharma</strong>).
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                      <p className="font-semibold text-light-on-surface mb-1 flex items-center gap-1.5">
                        <DeviceMobile className="w-4 h-4 text-primary" aria-hidden="true" />
                        On Android / iPhone
                      </p>
                      <p className="text-light-on-surface-variant">
                        In Chrome on Android, tap <strong>&#8942;</strong> &rarr; <strong>Install app</strong> / <strong>Add to Home screen</strong>. On iPhone Safari, tap <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>.
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="w-full min-h-[40px] rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-xs font-semibold transition-colors"
                >
                  Got it
                </button>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
