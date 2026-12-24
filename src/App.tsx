import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AboutArtist } from './components/AboutArtist';
import { AdminPanel } from './components/AdminPanel';
import { ArtworkPage } from './components/ArtworkPage';
import { CertificateVerifier } from './components/CertificateVerifier';
import { CheckoutDrawer } from './components/CheckoutDrawer';
import { ContactPage } from './components/ContactPage';
import { CustomConfigurator } from './components/CustomConfigurator';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FogHelloIntro } from './components/FogHelloIntro';
import { FrostedGlassBackdrop } from './components/FrostedGlassBackdrop';
import { Header } from './components/Header';
import { LaunchOfferModal } from './components/LaunchOfferModal';
import {
  DEFAULT_SITE_SETTINGS,
  INITIAL_PRICING_HISTORY,
  INITIAL_PRODUCTS,
} from './data/catalog';
import { auth, googleProvider } from './firebase';
import {
  AdminInlineEditorModal,
  type InlineEditTarget,
} from './components/AdminInlineEditorModal';
import { UndoToastBar, type UndoToastState } from './components/AdminSafetyUI';
import {
  checkIsAdmin,
  fetchPricingHistory,
  fetchProducts,
  fetchSiteSettings,
  updateSiteSettingsAdmin,
  upsertProductAdmin,
} from './services/firestoreService';
import { normalizeSiteContent } from './utils/siteContent';
import { PREWARM_ASSET_URLS } from './utils/assetUrls';
import type {
  AppSection,
  CartItem,
  CustomArtworkConfig,
  PricingHistoryEntry,
  Product,
  SiteSettings,
} from './types';
import { CUSTOM_SIZES, type MirrorEditionId, type MirrorSizeId } from './utils/pricing';

import { Studio3DView } from './components/Studio3DView';

const STORAGE_CART_KEY = 'ak_kalakar_cart_v1';
const STORAGE_OFFER_KEY = 'ak_kalakar_offer_unlocked_v1';
const STORAGE_PRODUCTS_CACHE_KEY = 'ak_kalakar_products_cache_v1';
const STORAGE_SETTINGS_CACHE_KEY = 'ak_kalakar_settings_cache_v1';

function readCachedProducts(): Product[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRODUCTS_CACHE_KEY);
    if (!raw) return INITIAL_PRODUCTS;
    const parsed = JSON.parse(raw) as Product[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_PRODUCTS;
  } catch {
    return INITIAL_PRODUCTS;
  }
}

function readCachedSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_SITE_SETTINGS;
    const parsed = JSON.parse(raw) as SiteSettings;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SITE_SETTINGS;
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...parsed,
      content: normalizeSiteContent(parsed.content),
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

function AppShell() {
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    return !params.has('autostart') && params.get('payment') !== 'success';
  });
  const [activeSection, setActiveSection] = useState<AppSection>(() => {
    if (typeof window === 'undefined') return 'home';
    const params = new URLSearchParams(window.location.search);
    return params.get('payment') === 'success' ? 'custom' : 'home';
  });
  const [products, setProducts] = useState<Product[]>(readCachedProducts);
  const [pricingHistory, setPricingHistory] = useState<PricingHistoryEntry[]>(INITIAL_PRICING_HISTORY);
  const [settings, setSettings] = useState<SiteSettings>(readCachedSettings);
  const [liveUndoToast, setLiveUndoToast] = useState<UndoToastState | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [offerUnlocked, setOfferUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_OFFER_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isOfferModalOpen, setIsOfferModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedEdition, setSelectedEdition] = useState<MirrorEditionId>('single');
  const [selectedSizeId, setSelectedSizeId] = useState<MirrorSizeId>('12x12');
  const [inlineEditTarget, setInlineEditTarget] = useState<InlineEditTarget>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const [prodList, histList, siteCfg] = await Promise.all([
        fetchProducts(),
        fetchPricingHistory(),
        fetchSiteSettings(),
      ]);
      setProducts(prodList);
      setPricingHistory(histList);
      setSettings(siteCfg);
      try {
        localStorage.setItem(STORAGE_PRODUCTS_CACHE_KEY, JSON.stringify(prodList));
        localStorage.setItem(STORAGE_SETTINGS_CACHE_KEY, JSON.stringify(siteCfg));
      } catch {
        // Ignore storage quota errors
      }
    } catch {
      // Keep last cached/Firestore state cleanly if offline
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Prewarm primary WebP artwork & cutout assets into browser cache during idle time
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const warm = () => {
      for (const src of PREWARM_ASSET_URLS) {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 250);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const adminFlag = await checkIsAdmin(currentUser);
          setIsAdmin(adminFlag);
        } catch {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_OFFER_KEY, offerUnlocked ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [offerUnlocked]);

  useEffect(() => {
    const isHome = activeSection === 'home';
    document.documentElement.classList.toggle('home-locked', isHome);
    if (isHome) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    return () => {
      document.documentElement.classList.remove('home-locked');
    };
  }, [activeSection]);

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section === 'works' || section === 'limited' ? 'home' : section);
    if (section !== 'artwork') {
      setSelectedProduct(null);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleOpenArtworkPage = (product: Product) => {
    setSelectedProduct(product);
    setActiveSection('artwork');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleSignInGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setIsAdmin(false);
  };

  const handleAddProductToCart = (product: Product) => {
    const orderType = product.collection === 'limited' ? 'limited' : 'signature';
    setCart((prev) => {
      const existing = prev.find((i) => i.cartKey === product.id);
      if (existing) {
        return prev.map((i) =>
          i.cartKey === product.id ? { ...i, quantity: Math.min(20, i.quantity + 1) } : i
        );
      }
      return [
        ...prev,
        {
          cartKey: product.id,
          orderType,
          productId: product.id,
          productTitle: product.title,
          imageUrl: product.imageUrl,
          unitPrice: product.currentPrice,
          quantity: 1,
          launchOfferEligible: product.launchOfferEligible,
        },
      ];
    });
    setIsCartOpen(true);
  };

  const handleAddCustomToCart = (
    config: CustomArtworkConfig,
    unitPrice: number,
    launchEligible: boolean
  ) => {
    const cartKey = `custom-${config.sizeId}-${config.finishId}-${config.lightingId}-${Date.now()}`;
    setCart((prev) => [
      ...prev,
      {
        cartKey,
        orderType: 'custom',
        productId: 'custom-mirror',
        productTitle: `Custom Mirror (${CUSTOM_SIZES[config.sizeId].label})`,
        imageUrl: '',
        unitPrice,
        quantity: 1,
        launchOfferEligible: launchEligible,
        customConfig: { ...config, previewDataUrl: null },
      },
    ]);
    setIsCartOpen(true);
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div
      className={
        activeSection === 'home'
          ? 'relative h-dvh overflow-hidden overscroll-none text-[#121417] flex flex-col'
          : 'relative min-h-screen text-[#121417] flex flex-col'
      }
    >
      <FrostedGlassBackdrop animateDew={activeSection !== 'home'} />
      {showIntro && settings.enableFogIntro && (
        <FogHelloIntro onComplete={() => setShowIntro(false)} />
      )}
      {settings.maintenanceBanner.trim().length > 0 && (
        <div className="relative z-40 shrink-0 bg-[#121417]/92 backdrop-blur-md text-white text-[11px] font-light tracking-[0.06em] text-center px-4 py-2">
          {settings.maintenanceBanner}
        </div>
      )}
      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
        settings={settings}
        isAdmin={isAdmin}
        onEditHeader={isAdmin ? () => setInlineEditTarget({ scope: 'header' }) : undefined}
      />

      <main
        className={
          activeSection === 'home'
            ? 'relative z-10 flex-1 min-h-0 overflow-hidden'
            : 'relative z-10 flex-1'
        }
      >
        {/* Persistent 3D Art Studio: stays mounted across navigation so WebGL never reloads */}
        <div
          className={
            activeSection === 'home'
              ? 'relative w-full h-full overflow-hidden'
              : 'fixed inset-0 top-[84px] sm:top-[96px] -z-10 invisible opacity-0 pointer-events-none'
          }
          aria-hidden={activeSection !== 'home'}
        >
          <Studio3DView
            products={products}
            whatsappNumber={settings.whatsappNumber}
            isActive={activeSection === 'home'}
            introActive={!showIntro || !settings.enableFogIntro}
            studioTitle={normalizeSiteContent(settings.content).studioTitle}
            studioSubtitle={normalizeSiteContent(settings.content).studioSubtitle}
            isAdmin={isAdmin}
            onEditStudio={isAdmin ? () => setInlineEditTarget({ scope: 'studio' }) : undefined}
            onEditArtwork={
              isAdmin ? (product) => setInlineEditTarget({ scope: 'artwork', product }) : undefined
            }
            onOrderProduct={(edition, sizeId) => {
              setSelectedEdition(edition);
              setSelectedSizeId(sizeId);
              handleNavigate('custom');
            }}
          />
        </div>

        {activeSection === 'custom' && (
          settings.enableCustomStudio ? (
            <CustomConfigurator
              settings={settings}
              products={products}
              offerUnlocked={offerUnlocked}
              initialEdition={selectedEdition}
              initialSizeId={selectedSizeId}
              user={user}
              onBack={() => handleNavigate('home')}
              onAddCustomToCart={handleAddCustomToCart}
            />
          ) : (
            <section className="py-24 px-6">
              <div className="glass-panel rounded-3xl p-10 text-center max-w-xl mx-auto space-y-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#5C646D]">Studio Notice</p>
                <h1 className="font-display text-3xl font-light text-[#121417]">
                  Custom commissions are currently closed.
                </h1>
                <button
                  type="button"
                  onClick={() => handleNavigate('contact')}
                  className="glass-btn-primary rounded-full px-6 py-2.5 text-xs uppercase tracking-[0.16em]"
                >
                  Contact Studio
                </button>
              </div>
            </section>
          )
        )}

        {activeSection === 'about' && (
          <AboutArtist
            settings={settings}
            isAdmin={isAdmin}
            onEditAbout={isAdmin ? () => setInlineEditTarget({ scope: 'about' }) : undefined}
            onOpenAdmin={() => handleNavigate('admin')}
          />
        )}

        {activeSection === 'contact' && (
          <ContactPage
            settings={settings}
            onOpenCustom={() => handleNavigate('custom')}
          />
        )}

        {activeSection === 'artwork' && selectedProduct && (
          <ArtworkPage
            product={selectedProduct}
            allProducts={products}
            pricingHistory={pricingHistory}
            settings={settings}
            offerUnlocked={offerUnlocked}
            onBack={() => handleNavigate('home')}
            onSelectProduct={handleOpenArtworkPage}
            onAddToCart={handleAddProductToCart}
            onOpenCertificates={() => handleNavigate('certificates')}
          />
        )}

        {activeSection === 'certificates' && (
          settings.enableCertificates ? (
            <CertificateVerifier />
          ) : (
            <section className="py-24 px-6">
              <div className="glass-panel rounded-3xl p-10 text-center max-w-xl mx-auto space-y-4">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#5C646D]">Studio Notice</p>
                <h1 className="font-display text-3xl font-light text-[#121417]">
                  Certificate verification is temporarily paused.
                </h1>
              </div>
            </section>
          )
        )}

        {activeSection === 'admin' && (
          <AdminPanel
            user={user}
            isAdmin={isAdmin}
            products={products}
            pricingHistory={pricingHistory}
            settings={settings}
            onSignInGoogle={handleSignInGoogle}
            onSignOut={handleSignOut}
            onRefreshPublicData={loadPublicData}
          />
        )}
      </main>

      <LaunchOfferModal
        isOpen={isOfferModalOpen}
        onClose={() => setIsOfferModalOpen(false)}
        settings={settings}
        offerUnlocked={offerUnlocked}
        onUnlockSuccess={() => setOfferUnlocked(true)}
      />

      <CheckoutDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        settings={settings}
        offerUnlocked={offerUnlocked}
        user={user}
        onSignInGoogle={handleSignInGoogle}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onOpenOfferModal={() => {
          setIsCartOpen(false);
          setIsOfferModalOpen(true);
        }}
      />

      {isAdmin && (
        <>
          <AdminInlineEditorModal
            target={inlineEditTarget}
            settings={settings}
            onClose={() => setInlineEditTarget(null)}
            onSaveSettings={async (nextSettings) => {
              const prevSnapshot = settings;
              await updateSiteSettingsAdmin(nextSettings);
              await loadPublicData();
              setLiveUndoToast({
                id: Date.now(),
                message: 'Site content saved permanently.',
                onUndo: async () => {
                  await updateSiteSettingsAdmin(prevSnapshot);
                  await loadPublicData();
                },
              });
            }}
            onSaveProduct={async (nextProduct, previousPrice) => {
              if (!user) return;
              const prevSnapshot = products.find((p) => p.id === nextProduct.id) || null;
              await upsertProductAdmin(nextProduct, user.uid, previousPrice);
              await loadPublicData();
              if (prevSnapshot) {
                setLiveUndoToast({
                  id: Date.now(),
                  message: `Updated ${nextProduct.title}.`,
                  onUndo: async () => {
                    await upsertProductAdmin(prevSnapshot, user.uid, nextProduct.currentPrice);
                    await loadPublicData();
                  },
                });
              }
            }}
          />
          <UndoToastBar
            toast={liveUndoToast}
            onDismiss={() => setLiveUndoToast(null)}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
