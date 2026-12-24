import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Loader2,
  Maximize2,
  MessageCircle,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  submitCustomerOrderWithPhoto,
  type SubmitCustomerOrderParams,
} from '../services/firestoreService';
import {
  STUDIO_COUPLE_FRAMED_URL,
  STUDIO_SINGLE_FRAMED_URL,
} from '../studio3d/layout';
import type { CustomArtworkConfig, Product, SiteSettings } from '../types';
import {
  CUSTOM_SIZES,
  formatINR,
  type MirrorEditionId,
  type MirrorSizeId,
} from '../utils/pricing';
import {
  buildAvailableArtworks,
  buildFourStepSummaryText,
  buildWhatsAppApiUrl,
  buildWhatsAppNativeUri,
  calculateOrderTotals,
  clearPendingWhatsAppOrder,
  formatFullWhatsApp,
  generateInstantOrderId,
  getFullArtworkDisplayTitle,
  isMobileUserAgent,
  loadPendingWhatsAppOrder,
  MOST_POPULAR_SIZE_ID,
  openWhatsAppDirect,
  savePendingWhatsAppOrder,
  SIZE_DISPLAY_LABELS,
  validateDeliveryDetails,
  type DeliveryDetails,
  type FourStepOrderSummary,
  type OrderArtworkOption,
  type OrderConfirmationStatus,
} from '../utils/orderFlow';
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_ISO,
  fetchPinCityState,
} from '../utils/orderCardImage';
import { ArtworkLightbox, type LightboxImage } from './ArtworkLightbox';

interface CustomConfiguratorProps {
  settings: SiteSettings;
  products: Product[];
  offerUnlocked: boolean;
  initialEdition?: MirrorEditionId;
  initialSizeId?: MirrorSizeId;
  user?: User | null;
  onBack?: () => void;
  onAddCustomToCart: (config: CustomArtworkConfig, unitPrice: number, launchEligible: boolean) => void;
}

const EMPTY_DELIVERY: DeliveryDetails = {
  fullName: '',
  whatsappNumber: '',
  pinCode: '',
  city: '',
  state: '',
  completeAddress: '',
};

function parseSavedWhatsApp(raw: string): { countryIso: string; localNumber: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith('+')) {
    return { countryIso: DEFAULT_COUNTRY_ISO, localNumber: trimmed };
  }
  const sorted = [...COUNTRY_DIAL_CODES].sort((a, b) => b.dialCode.length - a.dialCode.length);
  const match = sorted.find((c) => trimmed.startsWith(c.dialCode));
  if (!match) {
    return { countryIso: DEFAULT_COUNTRY_ISO, localNumber: trimmed };
  }
  return {
    countryIso: match.iso,
    localNumber: trimmed.slice(match.dialCode.length).trim(),
  };
}

export const CustomConfigurator: React.FC<CustomConfiguratorProps> = ({
  settings,
  products,
  initialEdition = 'single',
  initialSizeId = MOST_POPULAR_SIZE_ID,
  user,
  onBack,
}) => {
  const artworkOptions = useMemo(() => {
    const base = buildAvailableArtworks(products, STUDIO_COUPLE_FRAMED_URL);
    return base.map((option) => ({
      ...option,
      imageUrl:
        option.editionType === 'couple'
          ? STUDIO_COUPLE_FRAMED_URL
          : STUDIO_SINGLE_FRAMED_URL,
    }));
  }, [products]);

  const initialArtworkId =
    initialEdition === 'couple' ? 'edition-couple' : 'edition-single';

  const [selectedArtworkId, setSelectedArtworkId] = useState<string>(initialArtworkId);
  const [customEdition, setCustomEdition] = useState<MirrorEditionId>(initialEdition);
  const [sizeId, setSizeId] = useState<MirrorSizeId>(initialSizeId);
  const prevInitialSizeIdRef = useRef<MirrorSizeId>(initialSizeId);

  const [uploadedImageName, setUploadedImageName] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');

  const [countryIso, setCountryIso] = useState<string>(DEFAULT_COUNTRY_ISO);
  const [delivery, setDelivery] = useState<DeliveryDetails>(EMPTY_DELIVERY);
  const [deliveryErrors, setDeliveryErrors] = useState<
    Partial<Record<keyof DeliveryDetails, string>>
  >({});

  const [pinLookupLoading, setPinLookupLoading] = useState(false);
  const [pinLookupNote, setPinLookupNote] = useState('');
  const pinRequestIdRef = useRef(0);
  const lastLookedUpPinRef = useRef('');

  const [orderId, setOrderId] = useState<string>('');
  const [confirmationStatus, setConfirmationStatus] =
    useState<OrderConfirmationStatus>('draft');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [sendStatusNote, setSendStatusNote] = useState('');
  const [submitError, setSubmitError] = useState('');
  const activeOrderIdRef = useRef<string>('');
  const lastOrderParamsRef = useRef<SubmitCustomerOrderParams | null>(null);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<LightboxImage[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedCountry = useMemo(
    () => COUNTRY_DIAL_CODES.find((c) => c.iso === countryIso) || COUNTRY_DIAL_CODES[0],
    [countryIso]
  );

  // Sync edition when user clicks Single or Couple Order on Home / 3D Studio
  useEffect(() => {
    setSelectedArtworkId(initialEdition === 'couple' ? 'edition-couple' : 'edition-single');
    setCustomEdition(initialEdition);
  }, [initialEdition]);

  // Sync size when user picks a different size in the 3D Studio after mount
  useEffect(() => {
    if (prevInitialSizeIdRef.current !== initialSizeId) {
      prevInitialSizeIdRef.current = initialSizeId;
      setSizeId(initialSizeId);
    }
  }, [initialSizeId]);

  // Restore any pending WhatsApp order draft (never marks it confirmed automatically)
  useEffect(() => {
    const pending = loadPendingWhatsAppOrder();
    if (!pending) return;
    if (/^AK-[A-Z0-9]{3,}$/.test(pending.orderId)) {
      setOrderId(pending.orderId);
      activeOrderIdRef.current = pending.orderId;
    }
    setSizeId(pending.sizeId || MOST_POPULAR_SIZE_ID);
    setUploadedImageName(pending.uploadedImageName || '');
    const savedDelivery = pending.delivery || EMPTY_DELIVERY;
    const parsedPhone = parseSavedWhatsApp(savedDelivery.whatsappNumber);
    setCountryIso(parsedPhone.countryIso);
    setDelivery({
      ...savedDelivery,
      whatsappNumber: parsedPhone.localNumber,
    });
    if (savedDelivery.pinCode && savedDelivery.pinCode.length === 6) {
      lastLookedUpPinRef.current = savedDelivery.pinCode;
    }
    if (pending.customEdition) {
      setCustomEdition(pending.customEdition);
    }
    const matched = artworkOptions.find((o) => o.title === pending.artworkTitle);
    if (matched) {
      setSelectedArtworkId(matched.id);
    }
    setConfirmationStatus(
      pending.status === 'whatsapp_confirmed'
        ? 'whatsapp_confirmed'
        : 'awaiting_whatsapp'
    );
  }, [artworkOptions]);

  // Auto-fill City & State when a valid 6-digit PIN code is entered
  useEffect(() => {
    const cleanPin = delivery.pinCode.replace(/\s+/g, '');
    if (cleanPin.length !== 6) {
      pinRequestIdRef.current += 1;
      lastLookedUpPinRef.current = '';
      setPinLookupLoading(false);
      setPinLookupNote('');
      return;
    }
    if (cleanPin === lastLookedUpPinRef.current) return;
    lastLookedUpPinRef.current = cleanPin;

    const requestId = ++pinRequestIdRef.current;
    setPinLookupLoading(true);
    setPinLookupNote('');

    fetchPinCityState(cleanPin).then((res) => {
      if (pinRequestIdRef.current !== requestId) return;
      setPinLookupLoading(false);
      if (!res) {
        setPinLookupNote('');
        return;
      }
      setDelivery((prev) => ({
        ...prev,
        city: res.city || prev.city,
        state: res.state || prev.state,
      }));
      setDeliveryErrors((prev) => {
        const next = { ...prev };
        if (res.city) delete next.city;
        if (res.state) delete next.state;
        return next;
      });
      setPinLookupNote(
        res.source === 'api' && res.city
          ? `${res.city}, ${res.state}`
          : res.state
      );
    });
  }, [delivery.pinCode]);

  const selectedArtwork: OrderArtworkOption =
    artworkOptions.find((o) => o.id === selectedArtworkId) || artworkOptions[0];

  const totals = useMemo(
    () =>
      calculateOrderTotals(
        selectedArtwork,
        sizeId,
        customEdition,
        delivery.pinCode,
        settings.shippingRates
      ),
    [selectedArtwork, sizeId, customEdition, delivery.pinCode, settings.shippingRates]
  );

  const fullWhatsAppNumber = useMemo(
    () => formatFullWhatsApp(selectedCountry.dialCode, delivery.whatsappNumber),
    [selectedCountry.dialCode, delivery.whatsappNumber]
  );

  const deliveryWithCountry: DeliveryDetails = useMemo(
    () => ({
      ...delivery,
      whatsappNumber: fullWhatsAppNumber || delivery.whatsappNumber,
    }),
    [delivery, fullWhatsAppNumber]
  );

  const currentOrderSummary: FourStepOrderSummary = useMemo(
    () => ({
      orderId,
      artworkTitle: selectedArtwork.title,
      artworkKind: selectedArtwork.kind,
      customEdition: selectedArtwork.kind === 'custom' ? customEdition : undefined,
      uploadedImageName,
      sizeId,
      sizeLabel: SIZE_DISPLAY_LABELS[sizeId],
      productPrice: totals.productPrice,
      deliveryCharge: totals.deliveryCharge,
      shippingZoneLabel: totals.shippingZoneLabel,
      shippingStatus: totals.shippingStatus,
      finalAmount: totals.finalAmount,
      delivery: deliveryWithCountry,
      status: confirmationStatus,
      createdAtIso: new Date().toISOString(),
    }),
    [
      orderId,
      selectedArtwork,
      customEdition,
      uploadedImageName,
      sizeId,
      totals,
      deliveryWithCountry,
      confirmationStatus,
    ]
  );

  const whatsappOrderText = useMemo(
    () => buildFourStepSummaryText(currentOrderSummary),
    [currentOrderSummary]
  );

  const whatsappApiUrl = useMemo(
    () => buildWhatsAppApiUrl(settings.whatsappNumber, whatsappOrderText),
    [settings.whatsappNumber, whatsappOrderText]
  );

  const whatsappNativeUri = useMemo(
    () => buildWhatsAppNativeUri(settings.whatsappNumber, whatsappOrderText),
    [settings.whatsappNumber, whatsappOrderText]
  );

  const isMobile = useMemo(() => isMobileUserAgent(), []);
  const directWhatsappHref = isMobile ? whatsappNativeUri : whatsappApiUrl;

  const handleOpenWhatsAppClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isMobile) {
      e.preventDefault();
      openWhatsAppDirect(settings.whatsappNumber, whatsappOrderText);
    }
  };

  const handleOpenPreview = (images: LightboxImage[], startIdx = 0) => {
    const valid = images.filter((i) => Boolean(i.src));
    if (valid.length === 0) return;
    setLightboxImages(valid);
    setLightboxIndex(Math.max(0, Math.min(valid.length - 1, startIdx)));
    setLightboxOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Image must be under 10 MB.');
      return;
    }
    setUploadedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedImageName(file.name.slice(0, 120));
      setPreviewDataUrl(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  };

  const updateDeliveryField = <K extends keyof DeliveryDetails>(
    field: K,
    value: string
  ) => {
    setDelivery((prev) => ({ ...prev, [field]: value }));
    if (deliveryErrors[field]) {
      setDeliveryErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const persistOrderInBackground = (params: SubmitCustomerOrderParams) => {
    const targetOrderId = params.orderId || '';
    lastOrderParamsRef.current = params;
    setSaveState('saving');
    setSubmitError('');

    submitCustomerOrderWithPhoto(params)
      .then(({ orderId: savedOrderId, photoSaved }) => {
        if (activeOrderIdRef.current !== targetOrderId) return;
        setSaveState('saved');
        setSendStatusNote(
          photoSaved
            ? `Order ${savedOrderId} saved with your reference photo for the studio.`
            : `Order ${savedOrderId} saved for the studio.`
        );
      })
      .catch((err) => {
        if (activeOrderIdRef.current !== targetOrderId) return;
        console.error('Background order save failed:', err);
        setSaveState('error');
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Could not save your order in the background. Please retry.'
        );
        setSendStatusNote(
          'WhatsApp already has your full order details. Tap Retry to also save a backup copy for the studio.'
        );
      });
  };

  const handleRetrySave = () => {
    if (!lastOrderParamsRef.current) return;
    persistOrderInBackground(lastOrderParamsRef.current);
  };

  const handleConfirmAndSend = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateDeliveryDetails(delivery, selectedCountry.dialCode);
    if (!check.valid) {
      setDeliveryErrors(check.errors);
      return;
    }
    setDeliveryErrors({});
    setSubmitError('');

    const instantOrderId = generateInstantOrderId('AK');
    const artworkFullTitle = getFullArtworkDisplayTitle(
      selectedArtwork.title,
      selectedArtwork.kind,
      customEdition
    );
    const cleanPin = delivery.pinCode.replace(/\s+/g, '');
    const combinedAddress = `${delivery.completeAddress.trim()}, ${delivery.city.trim()}, ${delivery.state.trim()} - ${cleanPin}`;

    const pendingOrder: FourStepOrderSummary = {
      ...currentOrderSummary,
      orderId: instantOrderId,
      delivery: deliveryWithCountry,
      status: 'awaiting_whatsapp',
      createdAtIso: new Date().toISOString(),
    };

    const orderText = buildFourStepSummaryText(pendingOrder);
    activeOrderIdRef.current = instantOrderId;
    setOrderId(instantOrderId);
    savePendingWhatsAppOrder(pendingOrder);
    setConfirmationStatus('awaiting_whatsapp');
    setSaveState('saving');
    setSendStatusNote('WhatsApp opened. Saving your order in the background...');

    // Launch WhatsApp synchronously inside the click gesture (0ms wait, avoids popup blockers)
    openWhatsAppDirect(settings.whatsappNumber, orderText);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Persist order & reference photo asynchronously in the background
    persistOrderInBackground({
      orderId: instantOrderId,
      userId: user?.uid || 'guest',
      customerName: delivery.fullName.trim(),
      customerEmail: user?.email || '',
      customerPhone: deliveryWithCountry.whatsappNumber.trim(),
      shippingAddress: combinedAddress,
      pinCode: cleanPin,
      city: delivery.city.trim(),
      state: delivery.state.trim(),
      completeAddress: delivery.completeAddress.trim(),
      orderType: selectedArtwork.kind === 'catalog' ? 'signature' : 'custom',
      productId: selectedArtwork.productId || selectedArtwork.id,
      productTitle: `${artworkFullTitle} (${SIZE_DISPLAY_LABELS[sizeId]})`,
      quantity: 1,
      customSize: CUSTOM_SIZES[sizeId].label,
      customFinish: 'Satin Frost',
      customLighting: 'Unlit',
      customNotes: 'Awaiting WhatsApp payment confirmation',
      productPrice: totals.productPrice,
      shippingCharge: totals.deliveryCharge,
      shippingZoneLabel: totals.shippingZoneLabel,
      totalPrice: totals.finalAmount,
      referencePhotoDataUrl: previewDataUrl,
      referencePhotoFileName: uploadedImageName || uploadedFile?.name || 'reference-photo.jpg',
      referencePhotoMimeType: uploadedFile?.type || 'image/jpeg',
    });
  };

  const displayArtworkTitle = getFullArtworkDisplayTitle(
    selectedArtwork.title,
    selectedArtwork.kind,
    customEdition
  );

  return (
    <section
      id="custom-artwork"
      className="min-h-[calc(100dvh-84px)] px-4 sm:px-6 lg:px-8 py-6 sm:py-10 animate-reveal"
    >
      <div className="max-w-[1040px] mx-auto space-y-6">
        {/* Header Bar: Back + Order Details Title + Live Total */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                data-testid="custom-back-button"
                className="glass-btn-secondary rounded-full px-3.5 py-1.5 inline-flex items-center gap-1.5 text-[11px] font-normal uppercase tracking-[0.18em] transition-colors shrink-0 no-print"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-light tracking-[-0.02em] text-[#121417] leading-tight">
                Order Details
              </h1>
              {orderId && (
                <p className="text-[11px] font-mono text-[#5C646D] tracking-[0.06em] mt-0.5">
                  {orderId}
                </p>
              )}
            </div>
          </div>

          <div className="ml-auto text-right">
            <span className="block text-[10px] uppercase tracking-[0.18em] text-[#5C646D]">
              {totals.shippingStatus === 'calculated'
                ? 'Total · incl. shipping'
                : 'Total'}
            </span>
            <span
              data-testid="order-live-total"
              className="font-mono text-lg sm:text-xl font-medium text-[#121417] tabular-nums"
            >
              {totals.shippingStatus === 'manual_confirmation'
                ? `${formatINR(totals.productPrice)} + Shipping`
                : formatINR(totals.finalAmount)}
            </span>
          </div>
        </div>

        {/* Status banners (never confirmed until customer completes WhatsApp) */}
        {confirmationStatus === 'awaiting_whatsapp' && (
          <div
            data-testid="awaiting-whatsapp-banner"
            className="glass-panel-subtle rounded-2xl p-4 flex items-start gap-3 border border-[#121417]/15"
          >
            {saveState === 'saving' ? (
              <Loader2
                className="w-4 h-4 text-[#121417] mt-0.5 shrink-0 animate-spin"
                aria-hidden="true"
              />
            ) : saveState === 'saved' ? (
              <Check className="w-4 h-4 text-[#121417] mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-4 h-4 text-[#121417] mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <div className="space-y-1.5 text-xs flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <p className="font-medium text-[#121417]">
                  {saveState === 'saving'
                    ? `Order Sent to WhatsApp · ${orderId}`
                    : saveState === 'saved'
                      ? `Order Saved · ${orderId}`
                      : saveState === 'error'
                        ? `Order Ready on WhatsApp · ${orderId}`
                        : orderId
                          ? `Order Ready · ${orderId}`
                          : 'Awaiting WhatsApp Confirmation'}
                </p>
                {saveState === 'saving' && (
                  <span
                    data-testid="background-save-status"
                    className="text-[10.5px] font-light text-[#5C646D]"
                  >
                    Saving in background…
                  </span>
                )}
                {saveState === 'saved' && (
                  <span
                    data-testid="background-save-status"
                    className="text-[10.5px] font-medium text-[#121417]"
                  >
                    Saved
                  </span>
                )}
              </div>
              <p className="font-light text-[#434950] leading-relaxed">
                {sendStatusNote ||
                  'Tap below to open WhatsApp with your complete order details.'}
              </p>
              {saveState === 'error' && submitError && (
                <p role="alert" className="text-[11px] text-red-700">
                  {submitError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-0.5">
                {orderId && (
                  <a
                    href={directWhatsappHref}
                    target={isMobile ? undefined : '_blank'}
                    rel={isMobile ? undefined : 'noopener noreferrer'}
                    onClick={handleOpenWhatsAppClick}
                    data-testid="direct-whatsapp-link"
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#121417] underline underline-offset-4"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open WhatsApp ({orderId})</span>
                  </a>
                )}
                {saveState === 'error' && lastOrderParamsRef.current && (
                  <button
                    type="button"
                    onClick={handleRetrySave}
                    data-testid="retry-save-button"
                    className="text-[11px] font-medium text-[#121417] underline underline-offset-4 cursor-pointer"
                  >
                    Retry Save
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearPendingWhatsAppOrder();
                    activeOrderIdRef.current = '';
                    lastOrderParamsRef.current = null;
                    setOrderId('');
                    setConfirmationStatus('draft');
                    setSaveState('idle');
                    setSendStatusNote('');
                    setSubmitError('');
                  }}
                  data-testid="start-new-order-button"
                  className="text-[11px] font-light text-[#5C646D] hover:text-[#121417] underline underline-offset-4 cursor-pointer"
                >
                  New Order
                </button>
              </div>
            </div>
          </div>
        )}

        {confirmationStatus === 'whatsapp_confirmed' && (
          <div
            data-testid="whatsapp-sent-banner"
            className="glass-panel-subtle rounded-2xl p-4 flex items-start gap-3 border border-[#121417]/20"
          >
            <Check className="w-4 h-4 text-[#121417] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1 text-xs">
              <p className="font-medium text-[#121417]">WhatsApp Message Sent</p>
              <p className="font-light text-[#434950] leading-relaxed">
                Thank you, {delivery.fullName}. Our studio will confirm your order on WhatsApp shortly.
              </p>
            </div>
          </div>
        )}

        {/* ==================== SINGLE FULL-SCREEN ORDER DETAILS FORM ==================== */}
        <form
          onSubmit={handleConfirmAndSend}
          noValidate
          data-testid="order-details-form"
          className="grid grid-cols-1 lg:grid-cols-[0.86fr_1.14fr] gap-5 lg:gap-6 items-start"
        >
          {/* LEFT COLUMN: Framed Studio Artwork + Reference Photo Upload */}
          <div className="space-y-4">
            {/* Selected Framed Mirror Artwork Card (Matches main 3D Studio wall frame) */}
            <div
              data-testid="selected-artwork-card"
              className="glass-panel rounded-[26px] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-[#5C646D]">
                  Selected Artwork
                </p>
                <button
                  type="button"
                  onClick={() => onBack?.()}
                  data-testid="change-artwork-button"
                  className="glass-btn-secondary h-8 px-3.5 rounded-full text-[10.5px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <span>Change</span>
                </button>
              </div>

              <div className="flex items-center gap-4 sm:flex-col sm:items-stretch">
                {/* Static Framed Studio Mirror Photograph (Not clickable) */}
                <div
                  data-testid="selected-artwork-image"
                  className="relative w-[128px] sm:w-full sm:max-w-[300px] sm:mx-auto aspect-square shrink-0 rounded-2xl overflow-hidden bg-[#D9D8D4] shadow-[0_18px_38px_-16px_rgba(18,20,23,0.34)] ring-1 ring-black/10 select-none"
                >
                  <img
                    src={selectedArtwork.imageUrl}
                    alt={displayArtworkTitle}
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-3 pt-0.5">
                  <div className="min-w-0">
                    <p
                      data-testid="selected-artwork-title"
                      className="text-base sm:text-lg font-medium text-[#121417] leading-snug"
                    >
                      {displayArtworkTitle}
                    </p>
                    <p className="text-xs font-light text-[#5C646D]">
                      {SIZE_DISPLAY_LABELS[sizeId]}
                    </p>
                  </div>
                  <span className="font-mono text-sm sm:text-base font-medium text-[#121417] tabular-nums shrink-0 mt-1 sm:mt-0">
                    {formatINR(totals.productPrice)}
                  </span>
                </div>
              </div>
            </div>

            {/* Reference Photo Upload Card */}
            <div
              data-testid="compact-photo-upload"
              className="glass-panel rounded-[26px] p-4 sm:p-5 space-y-3.5 border border-white/80"
            >
              <input
                ref={fileInputRef}
                id="custom-photo-upload"
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="flex items-center justify-between gap-3">
                <p className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-[#5C646D]">
                  Your Reference Photo
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="upload-photo-button"
                    className="glass-btn-secondary h-8 px-3.5 rounded-full text-[10.5px] font-medium uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    <span>{previewDataUrl ? 'Change' : 'Upload'}</span>
                  </button>
                  {previewDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedImageName('');
                        setUploadedFile(null);
                        setPreviewDataUrl(null);
                      }}
                      aria-label="Remove reference photo"
                      data-testid="remove-photo-button"
                      className="w-8 h-8 rounded-full glass-btn-secondary flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {previewDataUrl ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenPreview(
                        [{ src: previewDataUrl, alt: uploadedImageName || 'Reference photo' }],
                        0
                      )
                    }
                    aria-label="Preview reference photo"
                    className="relative w-full h-52 sm:h-60 rounded-2xl overflow-hidden bg-white/80 border border-black/8 flex items-center justify-center cursor-zoom-in group"
                  >
                    <img
                      src={previewDataUrl}
                      alt="Reference preview"
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute bottom-2.5 right-2.5 w-7 h-7 rounded-full bg-white/90 text-[#121417] border border-white flex items-center justify-center shadow-sm opacity-90 group-hover:opacity-100">
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <p className="text-xs font-medium text-[#121417] truncate">
                      {uploadedImageName}
                    </p>
                    <span className="text-[11px] font-light text-[#5C646D] shrink-0">
                      Ready to send
                    </span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-2xl border border-dashed border-[#121417]/22 bg-white/45 hover:bg-white/65 transition-colors px-4 py-6 flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
                >
                  <span className="w-11 h-11 rounded-full bg-white/80 border border-black/8 flex items-center justify-center">
                    <Upload className="w-4 h-4 text-[#434950]" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium text-[#121417]">
                    Upload the photo for your portrait
                  </span>
                  <span className="text-[11px] font-light text-[#5C646D]">
                    JPG, PNG or WebP &middot; Up to 10 MB
                  </span>
                </button>
              )}

              {uploadError && (
                <p role="alert" className="text-[11px] text-red-700 px-0.5">
                  {uploadError}
                </p>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Delivery Details + Price Breakdown + Send Order CTA */}
          <div className="glass-panel rounded-[26px] p-5 sm:p-6 space-y-4">
            <h2 className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-[#5C646D]">
              Delivery Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-[0.85fr_1.15fr] gap-4">
              <div className="space-y-1">
                <label htmlFor="delivery-name" className="block text-[11.5px] text-[#434950]">
                  Full Name
                </label>
                <input
                  id="delivery-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={delivery.fullName}
                  onChange={(e) => updateDeliveryField('fullName', e.target.value)}
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
                />
                {deliveryErrors.fullName && (
                  <p role="alert" className="text-[11px] text-red-700">
                    {deliveryErrors.fullName}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="delivery-whatsapp" className="block text-[11.5px] text-[#434950]">
                  WhatsApp Number
                </label>
                <div className="flex items-stretch gap-2">
                  <select
                    id="delivery-country-code"
                    aria-label="Country code"
                    data-testid="country-code-select"
                    value={countryIso}
                    onChange={(e) => setCountryIso(e.target.value)}
                    className="glass-input h-11 rounded-xl px-2 text-xs font-medium text-[#121417] shrink-0 w-[88px]"
                  >
                    {COUNTRY_DIAL_CODES.map((c) => (
                      <option key={c.iso} value={c.iso}>
                        {c.flag} {c.dialCode}
                      </option>
                    ))}
                  </select>
                  <input
                    id="delivery-whatsapp"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel-national"
                    value={delivery.whatsappNumber}
                    onChange={(e) =>
                      updateDeliveryField(
                        'whatsappNumber',
                        e.target.value.replace(/[^0-9\s-]/g, '').slice(0, 15)
                      )
                    }
                    className="glass-input flex-1 min-w-0 h-11 rounded-xl px-3.5 font-mono text-sm"
                  />
                </div>
                {deliveryErrors.whatsappNumber && (
                  <p role="alert" className="text-[11px] text-red-700">
                    {deliveryErrors.whatsappNumber}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="delivery-pin" className="block text-[11.5px] text-[#434950]">
                    PIN Code
                  </label>
                  {pinLookupLoading && (
                    <Loader2
                      className="w-3 h-3 text-[#5C646D] animate-spin"
                      aria-label="Looking up PIN code"
                    />
                  )}
                </div>
                <input
                  id="delivery-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  autoComplete="postal-code"
                  value={delivery.pinCode}
                  onChange={(e) =>
                    updateDeliveryField(
                      'pinCode',
                      e.target.value.replace(/[^0-9]/g, '').slice(0, 6)
                    )
                  }
                  className="glass-input w-full h-11 rounded-xl px-3.5 font-mono text-sm"
                />
                {pinLookupNote && !deliveryErrors.pinCode && (
                  <p
                    data-testid="pin-lookup-note"
                    className="text-[10.5px] text-[#5C646D] truncate"
                  >
                    {pinLookupNote}
                  </p>
                )}
                {deliveryErrors.pinCode && (
                  <p role="alert" className="text-[11px] text-red-700">
                    {deliveryErrors.pinCode}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="delivery-city" className="block text-[11.5px] text-[#434950]">
                  City
                </label>
                <input
                  id="delivery-city"
                  type="text"
                  required
                  autoComplete="address-level2"
                  value={delivery.city}
                  onChange={(e) => updateDeliveryField('city', e.target.value)}
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
                />
                {deliveryErrors.city && (
                  <p role="alert" className="text-[11px] text-red-700">
                    {deliveryErrors.city}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="delivery-state" className="block text-[11.5px] text-[#434950]">
                  State
                </label>
                <input
                  id="delivery-state"
                  type="text"
                  required
                  autoComplete="address-level1"
                  value={delivery.state}
                  onChange={(e) => updateDeliveryField('state', e.target.value)}
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
                />
                {deliveryErrors.state && (
                  <p role="alert" className="text-[11px] text-red-700">
                    {deliveryErrors.state}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="delivery-address" className="block text-[11.5px] text-[#434950]">
                Complete Delivery Address
              </label>
              <textarea
                id="delivery-address"
                rows={3}
                required
                autoComplete="street-address"
                value={delivery.completeAddress}
                onChange={(e) => updateDeliveryField('completeAddress', e.target.value)}
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
              {deliveryErrors.completeAddress && (
                <p role="alert" className="text-[11px] text-red-700">
                  {deliveryErrors.completeAddress}
                </p>
              )}
            </div>

            {/* Price + Shipping + Total Breakdown */}
            <div className="pt-3 border-t border-black/8">
              <dl className="divide-y divide-black/6 text-sm">
                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-[#434950] font-light">Price</dt>
                  <dd
                    data-testid="summary-product-price"
                    className="font-mono text-[#121417] tabular-nums"
                  >
                    {formatINR(totals.productPrice)}
                  </dd>
                </div>
                <div className="py-2 flex items-center justify-between gap-4">
                  <dt className="text-[#434950] font-light">
                    Shipping
                    {totals.shippingStatus === 'calculated' && totals.shippingZoneLabel && (
                      <span className="text-xs text-[#5C646D] ml-1.5">
                        ({totals.shippingZoneLabel})
                      </span>
                    )}
                  </dt>
                  <dd
                    data-testid="summary-delivery-charge"
                    className="font-mono text-[#121417] tabular-nums text-right"
                  >
                    {totals.shippingStatus === 'pending_pin'
                      ? 'Enter PIN'
                      : totals.deliveryCharge === null
                        ? 'Manual confirmation'
                        : totals.deliveryCharge === 0
                          ? 'Free'
                          : formatINR(totals.deliveryCharge)}
                  </dd>
                </div>
                <div className="pt-3 pb-1 flex items-center justify-between gap-4">
                  <dt className="text-[#121417] font-medium">Total</dt>
                  <dd
                    data-testid="summary-final-amount"
                    className="font-mono text-xl font-medium text-[#121417] tabular-nums text-right"
                  >
                    {totals.shippingStatus === 'manual_confirmation'
                      ? `${formatINR(totals.productPrice)} + Shipping`
                      : formatINR(totals.finalAmount)}
                  </dd>
                </div>
              </dl>

              {totals.shippingStatus === 'manual_confirmation' && (
                <p
                  role="status"
                  data-testid="summary-shipping-manual-note"
                  className="mt-2 rounded-xl bg-white/55 px-3.5 py-2.5 text-[11.5px] text-[#434950] border border-[#121417]/10 leading-relaxed"
                >
                  {totals.shippingMessage}
                </p>
              )}
            </div>

            {/* Single Direct WhatsApp Submit Button */}
            <div className="pt-2 space-y-2">
              {submitError && (
                <div className="space-y-1.5 text-center">
                  <p role="alert" className="text-xs text-red-700">
                    {submitError}
                  </p>
                  <a
                    href={directWhatsappHref}
                    target={isMobile ? undefined : '_blank'}
                    rel={isMobile ? undefined : 'noopener noreferrer'}
                    onClick={handleOpenWhatsAppClick}
                    className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#121417] underline underline-offset-4"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Message Admin Directly on WhatsApp</span>
                  </a>
                </div>
              )}
              {confirmationStatus === 'awaiting_whatsapp' && orderId ? (
                <a
                  href={directWhatsappHref}
                  target={isMobile ? undefined : '_blank'}
                  rel={isMobile ? undefined : 'noopener noreferrer'}
                  onClick={handleOpenWhatsAppClick}
                  data-testid="confirm-order-button"
                  className="group w-full h-[52px] rounded-full bg-[#121417] hover:bg-[#1E2227] active:scale-[0.99] text-white shadow-[0_10px_28px_-10px_rgba(18,20,23,0.45)] ring-1 ring-white/15 inline-flex items-center justify-center gap-2.5 text-[11.5px] font-medium uppercase tracking-[0.18em] transition-all cursor-pointer"
                >
                  <MessageCircle
                    className="w-4 h-4 text-white/90 transition-transform duration-200 group-hover:scale-105"
                    aria-hidden="true"
                  />
                  <span>Open WhatsApp ({orderId})</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-white/75 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </a>
              ) : (
                <button
                  type="submit"
                  data-testid="confirm-order-button"
                  className="group w-full h-[52px] rounded-full bg-[#121417] hover:bg-[#1E2227] active:scale-[0.99] text-white shadow-[0_10px_28px_-10px_rgba(18,20,23,0.45)] ring-1 ring-white/15 inline-flex items-center justify-center gap-2.5 text-[11.5px] font-medium uppercase tracking-[0.18em] transition-all cursor-pointer"
                >
                  <MessageCircle
                    className="w-4 h-4 text-white/90 transition-transform duration-200 group-hover:scale-105"
                    aria-hidden="true"
                  />
                  <span>Send Order on WhatsApp</span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-white/75 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      <ArtworkLightbox
        images={lightboxImages}
        initialIndex={lightboxIndex}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </section>
  );
};
