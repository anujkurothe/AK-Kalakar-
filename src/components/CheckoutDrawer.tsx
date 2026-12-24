import React, { useState } from 'react';
import { CheckCircle2, MessageCircle, Minus, Plus, Shield, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { createOrderInFirestore } from '../services/firestoreService';
import type { CartItem, SiteSettings } from '../types';
import { optimizeAssetUrl } from '../utils/assetUrls';
import { QRCodeSVG } from 'qrcode.react';
import {
  applyLaunchOfferPricing,
  buildUpiPaymentUrl,
  buildWhatsAppOrderUrl,
  CUSTOM_FINISHES,
  CUSTOM_LIGHTING,
  CUSTOM_SIZES,
  formatINR,
  UPI_ID,
} from '../utils/pricing';
import {
  buildWhatsAppApiUrl,
  buildWhatsAppNativeUri,
  isMobileUserAgent,
  openWhatsAppDirect,
} from '../utils/orderFlow';

interface CheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: SiteSettings;
  offerUnlocked: boolean;
  user: User | null;
  onSignInGoogle: () => Promise<void>;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  onOpenOfferModal: () => void;
}

interface OrderReceipt {
  orderIds: string[];
  customerName: string;
  totalPrice: number;
  whatsappUrl: string;
  savedToDatabase: boolean;
}

export const CheckoutDrawer: React.FC<CheckoutDrawerProps> = ({
  isOpen,
  onClose,
  items,
  settings,
  offerUnlocked,
  user,
  onSignInGoogle,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOpenOfferModal,
}) => {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);

  if (!isOpen) return null;

  let launchOfferUsed = false;
  const computedLines = items.map((item) => {
    const canTryOffer = !launchOfferUsed && item.launchOfferEligible;
    const calc = applyLaunchOfferPricing({
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      launchOfferActive: settings.launchOfferActive,
      offerUnlocked,
      launchOfferPrice: settings.launchOfferPrice,
      slotsRemaining: settings.launchOfferSlotsRemaining,
      eligible: canTryOffer,
    });
    if (calc.launchOfferApplied) {
      launchOfferUsed = true;
    }
    return { item, ...calc };
  });

  const subtotal = computedLines.reduce((sum, l) => sum + l.item.unitPrice * l.item.quantity, 0);
  const totalDiscount = computedLines.reduce((sum, l) => sum + l.discountAmount, 0);
  const grandTotal = computedLines.reduce((sum, l) => sum + l.totalPrice, 0);

  const validateCustomerForm = (): string | null => {
    if (items.length === 0) return 'Your bag is empty.';
    if (customerName.trim().length < 2) return 'Please enter your full name.';
    if (!customerEmail.includes('@') || customerEmail.trim().length < 5) {
      return 'Please enter a valid email address.';
    }
    if (customerPhone.trim().replace(/[^0-9+]/g, '').length < 7) {
      return 'Please enter a valid phone / WhatsApp number.';
    }
    if (shippingAddress.trim().length < 5) {
      return 'Please enter a delivery city and address.';
    }
    return null;
  };

  const buildCombinedWhatsAppUrl = (orderRef: string) => {
    const summaryTitles = computedLines
      .map((l) => {
        if (l.item.customConfig) {
          const c = l.item.customConfig;
          return `${l.item.productTitle} (${CUSTOM_SIZES[c.sizeId].label}, ${
            CUSTOM_FINISHES[c.finishId].label
          }, ${CUSTOM_LIGHTING[c.lightingId].label}) x${l.item.quantity}`;
        }
        return `${l.item.productTitle} x${l.item.quantity}`;
      })
      .join(' + ');

    return buildWhatsAppOrderUrl(settings.whatsappNumber, {
      orderId: orderRef,
      orderType: items[0]?.orderType || 'signature',
      productTitle: summaryTitles,
      totalPrice: grandTotal,
      launchOfferApplied: totalDiscount > 0,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      shippingAddress: shippingAddress.trim(),
    });
  };

  const handleSaveOrderToRegistry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const validationError = validateCustomerForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    if (!user) {
      try {
        await onSignInGoogle();
      } catch {
        setErrorMsg('Google sign-in was cancelled. You can also place your order via WhatsApp.');
      }
      return;
    }

    setSubmitting(true);
    try {
      const createdIds: string[] = [];
      for (const line of computedLines) {
        const cfg = line.item.customConfig;
        const id = await createOrderInFirestore({
          userId: user.uid,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          shippingAddress: shippingAddress.trim(),
          orderType: line.item.orderType,
          productId: line.item.productId,
          productTitle: line.item.productTitle,
          quantity: line.item.quantity,
          customSize: cfg ? CUSTOM_SIZES[cfg.sizeId].label : '',
          customFinish: cfg ? CUSTOM_FINISHES[cfg.finishId].label : '',
          customLighting: cfg ? CUSTOM_LIGHTING[cfg.lightingId].label : '',
          customNotes: cfg ? cfg.notes : '',
          customImageRef: cfg ? cfg.imageName : '',
          unitPrice: line.item.unitPrice,
          discountAmount: line.discountAmount,
          totalPrice: line.totalPrice,
          launchOfferApplied: line.launchOfferApplied,
          whatsappDispatched: false,
        });
        createdIds.push(id);
      }

      const whatsappUrl = buildCombinedWhatsAppUrl(createdIds.join(', '));
      setReceipt({
        orderIds: createdIds,
        customerName: customerName.trim(),
        totalPrice: grandTotal,
        whatsappUrl,
        savedToDatabase: true,
      });
      onClearCart();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save order right now. Please try WhatsApp.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirectWhatsAppOrder = async () => {
    setErrorMsg('');
    const validationError = validateCustomerForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const createdIds: string[] = [];
      for (const line of computedLines) {
        const cfg = line.item.customConfig;
        const id = await createOrderInFirestore({
          userId: user?.uid || 'guest',
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          shippingAddress: shippingAddress.trim(),
          orderType: line.item.orderType,
          productId: line.item.productId,
          productTitle: line.item.productTitle,
          quantity: line.item.quantity,
          customSize: cfg ? CUSTOM_SIZES[cfg.sizeId].label : '',
          customFinish: cfg ? CUSTOM_FINISHES[cfg.finishId].label : '',
          customLighting: cfg ? CUSTOM_LIGHTING[cfg.lightingId].label : '',
          customNotes: cfg ? cfg.notes : '',
          customImageRef: cfg ? cfg.imageName : '',
          unitPrice: line.item.unitPrice,
          discountAmount: line.discountAmount,
          totalPrice: line.totalPrice,
          launchOfferApplied: line.launchOfferApplied,
          whatsappDispatched: true,
        });
        createdIds.push(id);
      }

      const refId = createdIds.join(', ');
      const whatsappUrl = buildCombinedWhatsAppUrl(refId);
      setReceipt({
        orderIds: createdIds,
        customerName: customerName.trim(),
        totalPrice: grandTotal,
        whatsappUrl,
        savedToDatabase: true,
      });
      onClearCart();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not save your order to the studio registry. Please check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bag-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-[#18181B]/45 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg bg-white border-l border-[#EFEFEF] h-full flex flex-col justify-between overflow-y-auto shadow-2xl">
        <div className="p-6 border-b border-[#EFEFEF] flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#8A8A8A]">Acquisition Bag</p>
            <h2 id="bag-drawer-title" className="text-xl font-normal tracking-tight text-[#111111]">
              {receipt ? 'Order Confirmed' : `Selected Works (${items.length})`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setReceipt(null);
              onClose();
            }}
            aria-label="Close bag drawer"
            className="p-2 text-[#8A8A8A] hover:text-[#111111] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex-1 space-y-6">
          {receipt ? (
            <div className="border border-[#E5E4E0] bg-white p-6 space-y-5">
              <div className="flex items-center gap-3 text-[#18181B]">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium">
                    {receipt.savedToDatabase
                      ? 'Order Recorded in Studio Registry'
                      : 'WhatsApp Order Brief Prepared'}
                  </p>
                  <p className="text-xs font-mono text-[#71717A]">
                    Ref: {receipt.orderIds.join(', ')}
                  </p>
                </div>
              </div>

              <div className="border-t border-[#E5E4E0] pt-4 space-y-2 text-xs text-[#52525B]">
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Collector</span>
                  <span className="text-[#18181B] font-medium">{receipt.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Order Total</span>
                  <span className="font-mono text-[#18181B] tabular-nums font-medium">
                    {formatINR(receipt.totalPrice)}
                  </span>
                </div>
              </div>

              {/* Direct UPI QR Payment Box */}
              <div className="rounded-xl border border-[#EFEFEF] bg-[#FAFAFA] p-4 flex flex-col items-center text-center space-y-3">
                <p className="text-[10.5px] uppercase tracking-[0.18em] text-[#8A8A8A]">
                  Pay via UPI (India)
                </p>
                <div className="bg-white p-3 rounded-xl border border-[#EFEFEF]">
                  <QRCodeSVG
                    value={buildUpiPaymentUrl({
                      amountInr: receipt.totalPrice,
                      note: `AK KALAKAR ${receipt.orderIds[0] || ''}`.trim(),
                    })}
                    size={148}
                    level="M"
                  />
                </div>
                <p className="text-xs font-mono text-[#171717]">{UPI_ID}</p>
                <a
                  href={buildUpiPaymentUrl({
                    amountInr: receipt.totalPrice,
                    note: `AK KALAKAR ${receipt.orderIds[0] || ''}`.trim(),
                  })}
                  className="w-full rounded-full inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#171717] bg-white text-[#171717] text-xs font-medium hover:bg-[#171717] hover:text-white transition-colors"
                >
                  <span>Pay {formatINR(receipt.totalPrice)} in UPI App</span>
                </a>
              </div>

              <p className="text-xs text-[#52525B] leading-relaxed">
                Complete payment via UPI or send your order brief on WhatsApp to confirm delivery.
              </p>

              {(() => {
                let messageText = '';
                try {
                  const parsed = new URL(receipt.whatsappUrl);
                  messageText = parsed.searchParams.get('text') || '';
                } catch {
                  messageText = '';
                }
                const mobile = isMobileUserAgent();
                const href = mobile
                  ? buildWhatsAppNativeUri(settings.whatsappNumber, messageText)
                  : buildWhatsAppApiUrl(settings.whatsappNumber, messageText);
                return (
                  <a
                    href={href}
                    target={mobile ? undefined : '_blank'}
                    rel={mobile ? undefined : 'noopener noreferrer'}
                    onClick={(e) => {
                      if (mobile) {
                        e.preventDefault();
                        openWhatsAppDirect(settings.whatsappNumber, messageText);
                      }
                    }}
                    className="w-full rounded-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#18181B] text-[#FAF9F7] text-xs font-medium hover:bg-zinc-800 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Send Order Brief on WhatsApp</span>
                  </a>
                );
              })()}
            </div>
          ) : items.length === 0 ? (
            <div className="border border-[#E5E4E0] bg-white p-10 text-center space-y-3">
              <p className="text-sm text-[#18181B]">Your acquisition bag is empty.</p>
              <p className="text-xs text-[#71717A]">
                Configure your custom 12&times;12 in frosted mirror portrait to place a request.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {computedLines.map(({ item, launchOfferApplied, totalPrice }) => (
                  <div
                    key={item.cartKey}
                    className="border border-[#E5E4E0] bg-white p-4 flex gap-4"
                  >
                    {item.imageUrl ? (
                      <img
                        src={optimizeAssetUrl(item.imageUrl)}
                        alt={item.productTitle}
                        loading="eager"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-20 h-16 object-cover bg-[#F3F2EF] border border-[#E5E4E0] shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-16 bg-[#F3F2EF] border border-[#E5E4E0] flex items-center justify-center text-[10px] font-mono text-[#71717A] shrink-0">
                        CUSTOM
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-medium text-[#18181B] truncate">
                            {item.productTitle}
                          </h3>
                          <p className="text-xs font-mono text-[#71717A]">
                            {item.orderType === 'custom' && item.customConfig
                              ? `${CUSTOM_SIZES[item.customConfig.sizeId].label} · ${
                                  CUSTOM_FINISHES[item.customConfig.finishId].label
                                }`
                              : item.orderType === 'limited'
                              ? 'Limited Edition'
                              : 'Signature Collection'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartKey)}
                          aria-label={`Remove ${item.productTitle}`}
                          className="p-1 text-[#71717A] hover:text-[#18181B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="inline-flex items-center border border-[#D4D4D8] bg-[#FAF9F7]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, -1)}
                            aria-label={`Decrease quantity of ${item.productTitle}`}
                            className="p-1.5 text-[#52525B] hover:text-[#18181B]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-mono tabular-nums text-[#18181B]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.cartKey, 1)}
                            aria-label={`Increase quantity of ${item.productTitle}`}
                            className="p-1.5 text-[#52525B] hover:text-[#18181B]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="text-right">
                          <span className="font-mono text-sm text-[#18181B] tabular-nums">
                            {formatINR(totalPrice)}
                          </span>
                          {launchOfferApplied && (
                            <p className="text-[11px] font-mono text-[#52525B]">
                              Launch {formatINR(settings.launchOfferPrice)} applied
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {settings.launchOfferActive && (
                <div className="border border-[#E5E4E0] bg-white p-4 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="text-[#18181B] font-medium">
                      {offerUnlocked
                        ? `Launch Offer ${settings.launchOfferCode} Unlocked`
                        : `Have a ${formatINR(settings.launchOfferPrice)} Launch Code?`}
                    </p>
                    <p className="text-[#71717A] mt-0.5">
                      {offerUnlocked
                        ? totalDiscount > 0
                          ? `Saving ${formatINR(totalDiscount)} on eligible piece`
                          : 'Applies automatically to eligible Signature pieces'
                        : 'Unlock special launch allocation before checkout'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenOfferModal}
                    className="text-[#18181B] underline underline-offset-4 shrink-0"
                  >
                    {offerUnlocked ? 'Active' : 'Unlock'}
                  </button>
                </div>
              )}

              <div className="border-t border-[#E5E4E0] pt-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#52525B]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex justify-between text-[#18181B]">
                    <span>Launch Offer Savings</span>
                    <span className="font-mono tabular-nums">-{formatINR(totalDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#18181B] font-medium pt-2 border-t border-[#E5E4E0]">
                  <span>Total</span>
                  <span className="font-mono text-lg tabular-nums">{formatINR(grandTotal)}</span>
                </div>
              </div>

              <form onSubmit={handleSaveOrderToRegistry} className="space-y-4 border-t border-[#E5E4E0] pt-5">
                <p className="text-xs font-mono tracking-wider text-[#71717A]">
                  COLLECTOR DETAILS
                </p>

                <div className="space-y-3">
                  <div>
                    <label htmlFor="checkout-name" className="block text-xs text-[#52525B] mb-1">
                      Full Name
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full bg-white border border-[#D4D4D8] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#18181B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="checkout-email" className="block text-xs text-[#52525B] mb-1">
                        Email Address
                      </label>
                      <input
                        id="checkout-email"
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="collector@domain.com"
                        className="w-full bg-white border border-[#D4D4D8] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#18181B]"
                      />
                    </div>
                    <div>
                      <label htmlFor="checkout-phone" className="block text-xs text-[#52525B] mb-1">
                        WhatsApp / Phone
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full bg-white border border-[#D4D4D8] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#18181B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="checkout-address" className="block text-xs text-[#52525B] mb-1">
                      Delivery Address & City
                    </label>
                    <textarea
                      id="checkout-address"
                      rows={2}
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Street, Apartment, City, PIN Code"
                      className="w-full bg-white border border-[#D4D4D8] px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#18181B]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p
                    role="alert"
                    className="text-xs text-[#18181B] border border-[#18181B]/30 bg-[#F3F2EF] px-3 py-2"
                  >
                    {errorMsg}
                  </p>
                )}

                <div className="space-y-2.5 pt-2">
                  {settings.orderHandlingMode !== 'registry_only' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleDirectWhatsAppOrder}
                      className="w-full rounded-full inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#181818] text-white text-xs font-medium hover:bg-black disabled:opacity-50 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>{submitting ? 'Saving Order...' : 'Order via WhatsApp Concierge'}</span>
                    </button>
                  )}

                  {settings.orderHandlingMode !== 'whatsapp_only' && (
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`w-full rounded-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-xs font-medium disabled:opacity-50 transition-colors ${
                        settings.orderHandlingMode === 'registry_only'
                          ? 'bg-[#181818] text-white hover:bg-black'
                          : 'border border-[#E5E5E5] bg-white text-[#111111] hover:border-[#111111]'
                      }`}
                    >
                      <Shield className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {submitting
                          ? 'Saving to Registry...'
                          : user
                          ? 'Save Order to Studio Registry'
                          : 'Sign in with Google & Save Order'}
                      </span>
                    </button>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
