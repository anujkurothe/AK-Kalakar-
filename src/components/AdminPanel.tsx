import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Database,
  Download,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { QRCodeCanvas } from 'qrcode.react';
import { INITIAL_PRODUCTS } from '../data/catalog';
import { BOOTSTRAPPED_ADMIN_EMAILS, isBootstrappedAdminEmail } from '../firebase';
import {
  STUDIO_COUPLE_FRAMED_URL,
  STUDIO_SINGLE_FRAMED_URL,
} from '../studio3d/layout';
import { optimizeAssetUrl } from '../utils/assetUrls';
import {
  addCoAdmin,
  deleteOrderDocOnlyAdmin,
  deleteOrderPhotoChunksAdmin,
  deleteProductAdmin,
  fetchAdminsList,
  fetchAllOrdersAdmin,
  fetchOrderReferencePhotoAdmin,
  removeCoAdmin,
  restoreOrderAdmin,
  restoreProductAdmin,
  seedStudioCatalogInFirestore,
  subscribeAllOrdersAdmin,
  toggleOrderReviewReceivedAdmin,
  updateOrderStatusAdmin,
  updateSiteSettingsAdmin,
  upsertProductAdmin,
} from '../services/firestoreService';
import {
  ConfirmActionModal,
  UndoToastBar,
  type ConfirmDialogState,
  type UndoToastState,
} from './AdminSafetyUI';
import type {
  AdminRecord,
  CollectionType,
  Order,
  OrderStatus,
  PricingHistoryEntry,
  Product,
  SiteSettings,
} from '../types';
import { formatINR, MIRROR_SIZE_ORDER, sanitizeWhatsAppNumber } from '../utils/pricing';
import {
  cloneShippingRates,
  DEFAULT_SHIPPING_RATES,
  INTERNAL_PACKAGE_DIMENSIONS,
  normalizeShippingRates,
  SHIPPING_ZONE_LABELS,
  SHIPPING_ZONE_ORDER,
  type ShippingRateTable,
  type ShippingZoneId,
} from '../utils/shipping';
import {
  buildAdminBillWhatsAppText,
  buildAdminPaidReceiptWhatsAppText,
  buildAdminShippedWhatsAppText,
  buildOrderUpiQrValue,
  isOrderPaid,
  openWhatsAppDirect,
  SIZE_DISPLAY_LABELS,
  type FourStepOrderSummary,
} from '../utils/orderFlow';
import {
  downloadOrderCardBlob,
  renderOrderSummaryCardPng,
  renderPaidReceiptCardPng,
  renderShippedCardPng,
} from '../utils/orderCardImage';
import {
  DEFAULT_SITE_CONTENT,
  normalizeSiteContent,
  SITE_CONTENT_LIMITS,
  type SiteContent,
} from '../utils/siteContent';

const couplePortraitImg = STUDIO_COUPLE_FRAMED_URL;

interface AdminPanelProps {
  user: User | null;
  isAdmin: boolean;
  products: Product[];
  pricingHistory: PricingHistoryEntry[];
  settings: SiteSettings;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshPublicData: () => Promise<void>;
}

type AdminTab = 'orders' | 'content' | 'catalog' | 'shipping' | 'controls';

type OrderFilterKey =
  | 'new_order'
  | 'payment_pending'
  | 'in_progress'
  | 'completed'
  | 'delivered'
  | 'cancelled';

const ORDER_FILTER_LABELS: Record<OrderFilterKey, string> = {
  new_order: 'New Order',
  payment_pending: 'Payment Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const ORDER_FILTER_KEYS: OrderFilterKey[] = [
  'new_order',
  'payment_pending',
  'in_progress',
  'completed',
  'delivered',
  'cancelled',
];

function orderMatchesFilter(order: Order, filter: OrderFilterKey): boolean {
  switch (filter) {
    case 'new_order':
      return order.status === 'pending';
    case 'payment_pending':
      return order.status === 'payment_pending';
    case 'in_progress':
      return order.status === 'in_production' || order.status === 'confirmed';
    case 'completed':
      return order.status === 'completed';
    case 'delivered':
      return order.status === 'delivered';
    case 'cancelled':
      return order.status === 'cancelled';
  }
}

function downloadCsv(filename: string, rows: string[][]) {
  const escaped = rows
    .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([escaped], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function resolveOrderSizeId(order: Order): '8x8' | '12x12' | '16x16' {
  const raw = `${order.customSize} ${order.productTitle}`.toLowerCase();
  if (raw.includes('16')) return '16x16';
  if (raw.includes('8')) return '8x8';
  return '12x12';
}

function resolvePortraitImg(order: Order): string {
  const idLower = (order.productId || '').toLowerCase();
  const titleLower = (order.productTitle || '').toLowerCase();
  if (idLower.includes('couple') || titleLower.includes('couple')) {
    return couplePortraitImg;
  }
  return STUDIO_SINGLE_FRAMED_URL;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  isAdmin,
  products,
  settings,
  onSignInGoogle,
  onSignOut,
  onRefreshPublicData,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilterKey>('new_order');
  const [coAdmins, setCoAdmins] = useState<AdminRecord[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);

  const [settingsDraft, setSettingsDraft] = useState<SiteSettings>(settings);

  const [orderPhotos, setOrderPhotos] = useState<
    Record<string, { dataUrl: string; fileName: string; mimeType: string }>
  >({});
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [generatingBillId, setGeneratingBillId] = useState<string | null>(null);
  const [activeQrValue, setActiveQrValue] = useState<string>('upi://pay?pa=7389875650@sbi&cu=INR');
  const qrBillCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [newCoAdminUid, setNewCoAdminUid] = useState('');
  const [newCoAdminEmail, setNewCoAdminEmail] = useState('');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState({
    id: '',
    title: '',
    subtitle: '',
    collection: 'signature' as CollectionType,
    description: '',
    dimensions: '12 × 12 in',
    medium: 'Low-Iron Silvered Mirror, Satin Frost Etch',
    imageUrl: '/assets/aistudio/clean_1000347679_e7dce4e1.webp',
    basePrice: 2999,
    maxEditions: 0,
    launchOfferEligible: false,
  });

  const pendingDeletedIdsRef = useRef<Set<string>>(new Set());
  const inFlightOrderDeletesRef = useRef<Map<string, Promise<void>>>(new Map());
  const chunkCleanupTimersRef = useRef<Map<string, number>>(new Map());
  const pendingPhotoCleanupMetaRef = useRef<Map<string, { photoChunkCount?: number }>>(new Map());
  const activeDeleteTokensRef = useRef<Map<string, number>>(new Map());

  const filterOutPendingDeletes = useCallback((list: Order[]) => {
    const pending = pendingDeletedIdsRef.current;
    if (pending.size === 0) return list;
    return list.filter((o) => !pending.has(o.id));
  }, []);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  useEffect(() => {
    return () => {
      chunkCleanupTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      chunkCleanupTimersRef.current.clear();
      pendingPhotoCleanupMetaRef.current.forEach(({ photoChunkCount }, orderId) => {
        void deleteOrderPhotoChunksAdmin(orderId, photoChunkCount).catch(() => {});
      });
      pendingPhotoCleanupMetaRef.current.clear();
    };
  }, []);

  const loadAdminRecords = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      const [ordersRes, adminsRes] = await Promise.allSettled([
        fetchAllOrdersAdmin(),
        fetchAdminsList(),
      ]);
      if (ordersRes.status === 'fulfilled') {
        setOrders(filterOutPendingDeletes(ordersRes.value));
      } else {
        setErrorMsg(ordersRes.reason instanceof Error ? ordersRes.reason.message : 'Failed to load orders.');
      }
      if (adminsRes.status === 'fulfilled') {
        setCoAdmins(adminsRes.value);
      }
    } finally {
      setLoadingAdmin(false);
    }
  }, [isAdmin, filterOutPendingDeletes]);

  useEffect(() => {
    loadAdminRecords();
  }, [loadAdminRecords]);

  useEffect(() => {
    if (!isAdmin) return;
    const unsubscribe = subscribeAllOrdersAdmin(
      (liveOrders) => {
        setOrders(filterOutPendingDeletes(liveOrders));
      },
      (msg) => {
        setErrorMsg(msg);
      }
    );
    return unsubscribe;
  }, [isAdmin, filterOutPendingDeletes]);

  const notify = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(''), 4500);
  };

  const isPermanentOwner = isBootstrappedAdminEmail(user?.email);

  const handleLoadOrderPhoto = async (order: Order): Promise<string | null> => {
    const existing = orderPhotos[order.id];
    if (existing?.dataUrl) return existing.dataUrl;
    if (!order.hasReferencePhoto) return null;
    setLoadingPhotoId(order.id);
    setErrorMsg('');
    try {
      const fetched = await fetchOrderReferencePhotoAdmin(order.id);
      if (fetched) {
        setOrderPhotos((prev) => ({ ...prev, [order.id]: fetched }));
        return fetched.dataUrl;
      }
      notify(`No reference photo chunks found for ${order.id}.`);
      return null;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load reference photo.');
      return null;
    } finally {
      setLoadingPhotoId(null);
    }
  };

  const handleDownloadOrderPhoto = (orderId: string) => {
    const photo = orderPhotos[orderId];
    if (!photo?.dataUrl) return;
    const ext = photo.mimeType.includes('png')
      ? 'png'
      : photo.mimeType.includes('webp')
        ? 'webp'
        : 'jpg';
    const link = document.createElement('a');
    link.href = photo.dataUrl;
    link.download = `AK-KALAKAR-${orderId}-reference.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const buildOrderSummaryForCard = (order: Order, paid: boolean): FourStepOrderSummary => {
    const sizeId = resolveOrderSizeId(order);
    const cleanedTitle =
      order.productTitle.replace(/\s*\([^)]*\)\s*$/, '').trim() || order.productTitle;
    return {
      orderId: order.id,
      artworkTitle: cleanedTitle,
      artworkKind: 'edition',
      uploadedImageName: order.customImageRef || '',
      sizeId,
      sizeLabel: SIZE_DISPLAY_LABELS[sizeId],
      productPrice:
        typeof order.productPrice === 'number' && order.productPrice > 0
          ? order.productPrice
          : order.unitPrice,
      deliveryCharge: order.shippingCharge === undefined ? 0 : order.shippingCharge,
      shippingZoneLabel: order.shippingZoneLabel ?? null,
      shippingStatus: order.shippingCharge === null ? 'manual_confirmation' : 'calculated',
      finalAmount: order.totalPrice,
      delivery: {
        fullName: order.customerName,
        whatsappNumber: order.customerPhone,
        pinCode: order.pinCode || '',
        city: order.city || '',
        state: order.state || '',
        completeAddress: order.completeAddress || order.shippingAddress,
      },
      status: paid ? 'whatsapp_confirmed' : 'awaiting_whatsapp',
      createdAtIso: order.createdAt,
    };
  };

  const copyBlobBestEffort = async (blob: Blob) => {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }
    } catch {
      // Clipboard image copy may not be supported on all browsers; file is already downloaded
    }
  };

  const buildPendingQrBillBlob = async (order: Order): Promise<Blob | null> => {
    const exactTotal = order.shippingCharge === null ? null : order.totalPrice;
    const nextQr = buildOrderUpiQrValue(order.id, exactTotal);
    setActiveQrValue(nextQr);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
    const refDataUrl = order.hasReferencePhoto ? await handleLoadOrderPhoto(order) : null;
    const summary = buildOrderSummaryForCard(order, false);
    return renderOrderSummaryCardPng(
      summary,
      resolvePortraitImg(order),
      refDataUrl,
      qrBillCanvasRef.current
    );
  };

  const buildPaidReceiptBlob = async (order: Order): Promise<Blob | null> => {
    const refDataUrl = order.hasReferencePhoto ? await handleLoadOrderPhoto(order) : null;
    const summary = buildOrderSummaryForCard(order, true);
    return renderPaidReceiptCardPng(
      summary,
      resolvePortraitImg(order),
      refDataUrl,
      order.paidAt || new Date().toISOString()
    );
  };

  const buildShippedCardBlob = async (order: Order): Promise<Blob | null> => {
    const refDataUrl = order.hasReferencePhoto ? await handleLoadOrderPhoto(order) : null;
    const summary = buildOrderSummaryForCard(order, true);
    return renderShippedCardPng(
      summary,
      resolvePortraitImg(order),
      refDataUrl,
      new Date().toISOString()
    );
  };

  const handleDownloadPendingBill = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildPendingQrBillBlob(order);
      if (!blob) {
        setErrorMsg('Could not generate bill image.');
        return;
      }
      downloadOrderCardBlob(blob, `AK-KALAKAR-Bill-${order.id}.png`);
      notify(`Bill with Payment QR downloaded for ${order.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate bill.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  /**
   * Sends the QR Bill on WhatsApp and automatically shifts New Orders into Payment Pending.
   */
  const handleSendPendingBillAndShift = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildPendingQrBillBlob(order);
      if (blob) {
        downloadOrderCardBlob(blob, `AK-KALAKAR-Bill-${order.id}.png`);
        await copyBlobBestEffort(blob);
      }

      const billText = buildAdminBillWhatsAppText(
        order.id,
        order.shippingCharge === null ? null : order.totalPrice
      );
      openWhatsAppDirect(order.customerPhone, billText);

      if (order.status === 'pending') {
        await updateOrderStatusAdmin(order.id, 'payment_pending', order.certificateId || '', {
          paymentStatus: 'pending',
        });
        await loadAdminRecords();
        notify(`Bill sent & ${order.id} moved to Payment Pending.`);
      } else {
        notify(`Bill downloaded & WhatsApp opened for ${order.id}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send bill on WhatsApp.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  const handleDownloadPaidReceipt = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildPaidReceiptBlob(order);
      if (!blob) {
        setErrorMsg('Could not generate Paid Receipt.');
        return;
      }
      downloadOrderCardBlob(blob, `AK-KALAKAR-Paid-Receipt-${order.id}.png`);
      notify(`Paid Collector Receipt downloaded for ${order.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate Paid Receipt.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  const handleSendPaidReceipt = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildPaidReceiptBlob(order);
      if (blob) {
        downloadOrderCardBlob(blob, `AK-KALAKAR-Paid-Receipt-${order.id}.png`);
        await copyBlobBestEffort(blob);
      }
      const message = buildAdminPaidReceiptWhatsAppText(
        order.id,
        order.totalPrice,
        order.customerName
      );
      openWhatsAppDirect(order.customerPhone, message);
      notify(`Paid Receipt downloaded & WhatsApp opened for ${order.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send Paid Receipt.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  /**
   * Marks order as In Progress (= PAID), generates the Premium Paid Collector Receipt PNG,
   * downloads/copies it, and opens customer WhatsApp immediately with the receipt text.
   */
  const handleMoveToInProgressAndSendPaid = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildPaidReceiptBlob(order);
      if (blob) {
        downloadOrderCardBlob(blob, `AK-KALAKAR-Paid-Receipt-${order.id}.png`);
        await copyBlobBestEffort(blob);
      }

      const message = buildAdminPaidReceiptWhatsAppText(
        order.id,
        order.totalPrice,
        order.customerName
      );
      openWhatsAppDirect(order.customerPhone, message);

      await updateOrderStatusAdmin(order.id, 'in_production', order.certificateId || '', {
        paymentStatus: 'paid',
        markPaidNow: true,
      });
      await loadAdminRecords();
      notify(`${order.id} marked Paid & In Progress — Paid Receipt sent on WhatsApp.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to mark In Progress.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  const handleDownloadShippedCard = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildShippedCardBlob(order);
      if (!blob) {
        setErrorMsg('Could not generate Dispatch Card.');
        return;
      }
      downloadOrderCardBlob(blob, `AK-KALAKAR-Shipped-${order.id}.png`);
      notify(`Dispatch Card downloaded for ${order.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate Dispatch Card.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  const handleSendShippedUpdate = async (order: Order) => {
    setGeneratingBillId(order.id);
    setErrorMsg('');
    try {
      const blob = await buildShippedCardBlob(order);
      if (blob) {
        downloadOrderCardBlob(blob, `AK-KALAKAR-Shipped-${order.id}.png`);
        await copyBlobBestEffort(blob);
      }
      const message = buildAdminShippedWhatsAppText(order.id, order.customerName);
      openWhatsAppDirect(order.customerPhone, message);
      notify(`Shipped Dispatch Card downloaded & WhatsApp opened for ${order.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send shipped update.');
    } finally {
      setGeneratingBillId(null);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    options?: { paymentStatus?: 'pending' | 'paid'; markPaidNow?: boolean },
    customNotice?: string
  ) => {
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      await updateOrderStatusAdmin(orderId, status, '', options);
      await loadAdminRecords();
      notify(customNotice || `Order ${orderId} updated.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleToggleReviewReceived = async (order: Order) => {
    const next = !order.reviewReceived;
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      await toggleOrderReviewReceivedAdmin(order.id, next);
      await loadAdminRecords();
      notify(
        next
          ? `10s review marked received for ${order.id}.`
          : `10s review mark cleared for ${order.id}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update review mark.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const showUndo = (message: string, onUndo: () => Promise<void>, undoLabel = 'Undo') => {
    setUndoToast({
      id: Date.now(),
      message,
      undoLabel,
      durationMs: 10000,
      onUndo,
    });
  };

  const requestConfirm = (dialog: Omit<ConfirmDialogState, 'onConfirm'>, action: () => Promise<void> | void) => {
    setConfirmDialog({
      ...dialog,
      onConfirm: async () => {
        setConfirmBusy(true);
        setErrorMsg('');
        try {
          await action();
          setConfirmDialog(null);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
        } finally {
          setConfirmBusy(false);
        }
      },
    });
  };

  const handleDeleteOrderConfirmed = (order: Order) => {
    const cachedPhoto = orderPhotos[order.id] || null;
    const orderId = order.id;
    const token = Date.now() + Math.random();
    activeDeleteTokensRef.current.set(orderId, token);

    // 1. Instant 0ms UI removal (modal closes immediately without blocking on network)
    pendingDeletedIdsRef.current.add(orderId);
    setOrders((prev) => prev.filter((o) => o.id !== orderId));

    // Clear any previous cleanup timer for the same order id
    const existingTimer = chunkCleanupTimersRef.current.get(orderId);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      chunkCleanupTimersRef.current.delete(orderId);
    }

    // 2. Delete ONLY the lightweight parent order doc in the background (~100ms).
    // Keep photoChunks alive during the 10s Undo window so Undo restores the photo intact.
    const deletePromise = deleteOrderDocOnlyAdmin(orderId)
      .then(() => {
        if (activeDeleteTokensRef.current.get(orderId) !== token) return;
        if (order.hasReferencePhoto) {
          pendingPhotoCleanupMetaRef.current.set(orderId, {
            photoChunkCount: order.photoChunkCount,
          });
          const timerId = window.setTimeout(() => {
            if (activeDeleteTokensRef.current.get(orderId) !== token) return;
            chunkCleanupTimersRef.current.delete(orderId);
            const meta = pendingPhotoCleanupMetaRef.current.get(orderId);
            pendingPhotoCleanupMetaRef.current.delete(orderId);
            if (meta) {
              void deleteOrderPhotoChunksAdmin(orderId, meta.photoChunkCount).catch(() => {});
            }
          }, 11000);
          chunkCleanupTimersRef.current.set(orderId, timerId);
        }
      })
      .catch((err) => {
        if (activeDeleteTokensRef.current.get(orderId) !== token) return;
        pendingDeletedIdsRef.current.delete(orderId);
        setOrders((prev) =>
          prev.some((o) => o.id === orderId) ? prev : [order, ...prev]
        );
        setErrorMsg(err instanceof Error ? err.message : `Could not delete order ${orderId}.`);
      })
      .finally(() => {
        if (activeDeleteTokensRef.current.get(orderId) !== token) return;
        inFlightOrderDeletesRef.current.delete(orderId);
        // Allow future live snapshots to stay clean once delete completes
        window.setTimeout(() => {
          if (activeDeleteTokensRef.current.get(orderId) !== token) return;
          pendingDeletedIdsRef.current.delete(orderId);
        }, 1500);
      });

    inFlightOrderDeletesRef.current.set(orderId, deletePromise);

    // 3. Offer 10-second one-click Undo
    showUndo(`Deleted order ${orderId}.`, async () => {
      // Invalidate this delete attempt immediately so no delayed chunk cleanup can fire
      activeDeleteTokensRef.current.delete(orderId);
      const cleanupTimer = chunkCleanupTimersRef.current.get(orderId);
      if (cleanupTimer !== undefined) {
        window.clearTimeout(cleanupTimer);
        chunkCleanupTimersRef.current.delete(orderId);
      }
      pendingPhotoCleanupMetaRef.current.delete(orderId);
      pendingDeletedIdsRef.current.delete(orderId);

      // Optimistically bring the order back immediately
      setOrders((prev) =>
        prev.some((o) => o.id === orderId) ? prev : [order, ...prev]
      );

      // Wait for any in-flight deleteDoc to finish before re-creating the doc
      const pendingDelete = inFlightOrderDeletesRef.current.get(orderId);
      inFlightOrderDeletesRef.current.delete(orderId);
      if (pendingDelete) {
        await pendingDelete.catch(() => {});
      }

      await restoreOrderAdmin(order, cachedPhoto);
      await loadAdminRecords();
      notify(`Restored order ${orderId}.`);
    });
  };

  const handleDeleteProductConfirmed = async (product: Product) => {
    await deleteProductAdmin(product.id);
    await onRefreshPublicData();
    showUndo(`Deleted ${product.title}.`, async () => {
      await restoreProductAdmin(product);
      await onRefreshPublicData();
      notify(`Restored ${product.title} to your catalog.`);
    });
  };

  const handleRemoveCoAdminConfirmed = async (admin: AdminRecord) => {
    await removeCoAdmin(admin.uid);
    await loadAdminRecords();
    showUndo(`Removed co-admin ${admin.email}.`, async () => {
      await addCoAdmin(admin.uid, admin.email);
      await loadAdminRecords();
      notify(`Restored co-admin ${admin.email}.`);
    });
  };

  const handleRestoreBaselineProduct = async (baseline: Product) => {
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      await restoreProductAdmin(baseline);
      await onRefreshPublicData();
      notify(`${baseline.title} restored to your live catalog.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Failed to restore ${baseline.title}.`);
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent, successMessage?: string) => {
    if (e) e.preventDefault();
    const prevSnapshot: SiteSettings = {
      ...settings,
      content: normalizeSiteContent(settings.content),
      shippingRates: normalizeShippingRates(settings.shippingRates),
    };
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      await updateSiteSettingsAdmin({
        id: 'launchOffer',
        launchOfferActive: settingsDraft.launchOfferActive,
        launchOfferPrice: Number(settingsDraft.launchOfferPrice),
        launchOfferCode: settingsDraft.launchOfferCode,
        launchOfferTitle: settingsDraft.launchOfferTitle,
        launchOfferSlotsRemaining: Number(settingsDraft.launchOfferSlotsRemaining),
        whatsappNumber: sanitizeWhatsAppNumber(settingsDraft.whatsappNumber),
        enableLimitedEditions: settingsDraft.enableLimitedEditions,
        enableCustomStudio: settingsDraft.enableCustomStudio,
        enableCollectorsList: settingsDraft.enableCollectorsList,
        enableCertificates: settingsDraft.enableCertificates,
        enableFogIntro: settingsDraft.enableFogIntro,
        orderHandlingMode: settingsDraft.orderHandlingMode,
        editionEscalationPercent: Number(settingsDraft.editionEscalationPercent),
        autoIssueCertificate: settingsDraft.autoIssueCertificate,
        maintenanceBanner: settingsDraft.maintenanceBanner,
        shippingRates: normalizeShippingRates(settingsDraft.shippingRates),
        content: normalizeSiteContent(settingsDraft.content),
      });
      await onRefreshPublicData();
      showUndo(successMessage || 'Settings saved permanently.', async () => {
        await updateSiteSettingsAdmin(prevSnapshot);
        await onRefreshPublicData();
        notify('Reverted settings to previous saved version.');
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update studio settings.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleSeedDatabase = async () => {
    if (!user) return;
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      const result = await seedStudioCatalogInFirestore(user.uid);
      await onRefreshPublicData();
      await loadAdminRecords();
      if (result.restoredProducts.length === 0 && !result.restoredSettings) {
        notify('All studio artworks and settings are already intact. No existing edits were changed.');
      } else {
        const parts: string[] = [];
        if (result.restoredProducts.length > 0) {
          parts.push(`Restored: ${result.restoredProducts.join(', ')}`);
        }
        if (result.restoredSettings) {
          parts.push('Restored missing default settings');
        }
        notify(`${parts.join(' · ')}. Your existing edits were preserved.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleToggleAvailability = async (product: Product) => {
    if (!user) return;
    const prevSnapshot = { ...product };
    setLoadingAdmin(true);
    try {
      await upsertProductAdmin({ ...product, available: !product.available }, user.uid);
      await onRefreshPublicData();
      showUndo(
        `${product.title} marked ${!product.available ? 'Available' : 'Paused'}.`,
        async () => {
          await upsertProductAdmin(prevSnapshot, user.uid);
          await onRefreshPublicData();
        }
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update availability.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleQuickPriceUpdate = async (product: Product, newPriceRaw: string) => {
    if (!user) return;
    const parsed = Number(newPriceRaw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const prevSnapshot = { ...product };
    setLoadingAdmin(true);
    try {
      await upsertProductAdmin(
        {
          ...product,
          currentPrice: Math.round(parsed),
          basePrice: product.collection === 'signature' ? Math.round(parsed) : product.basePrice,
        },
        user.uid,
        product.currentPrice
      );
      await onRefreshPublicData();
      showUndo(`Updated ${product.title} to ${formatINR(parsed)}.`, async () => {
        await upsertProductAdmin(prevSnapshot, user.uid, Math.round(parsed));
        await onRefreshPublicData();
        notify(`Reverted ${product.title} price to ${formatINR(prevSnapshot.currentPrice)}.`);
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Price update failed.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleSaveEditedProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingProduct) return;
    const original = products.find((p) => p.id === editingProduct.id);
    const savedTitle = editingProduct.title;
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      await upsertProductAdmin(
        editingProduct,
        user.uid,
        original ? original.currentPrice : undefined
      );
      setEditingProduct(null);
      await onRefreshPublicData();
      if (original) {
        showUndo(`Saved updates to ${savedTitle}.`, async () => {
          await upsertProductAdmin(original, user.uid, editingProduct.currentPrice);
          await onRefreshPublicData();
          notify(`Reverted ${original.title} to previous details.`);
        });
      } else {
        notify(`Saved updates to ${savedTitle}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update artwork.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const slugId = (newProduct.id || newProduct.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (slugId.length < 2) {
      setErrorMsg('Please enter a valid artwork title.');
      return;
    }
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      const isSold = newProduct.collection === 'sold';
      await upsertProductAdmin(
        {
          id: slugId,
          title: newProduct.title,
          subtitle: newProduct.subtitle || 'Frosted Mirror Study',
          collection: newProduct.collection,
          description:
            newProduct.description ||
            'Precision frosted mirror artwork crafted by Anuj Kurothe at AK KALAKAR Studio.',
          dimensions: newProduct.dimensions,
          medium: newProduct.medium,
          imageUrl: newProduct.imageUrl,
          basePrice: Number(newProduct.basePrice),
          currentPrice: Number(newProduct.basePrice),
          maxEditions: 0,
          soldEditions: isSold ? 1 : 0,
          available: !isSold,
          launchOfferEligible: false,
          sortOrder: products.length + 1,
        },
        user.uid
      );
      setNewProduct((prev) => ({ ...prev, id: '', title: '', subtitle: '', description: '' }));
      await onRefreshPublicData();
      notify(`Published ${newProduct.title} to studio catalog.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create artwork.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  const handleAddCoAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPermanentOwner) {
      setErrorMsg('Only permanent studio owners can add co-admins.');
      return;
    }
    setLoadingAdmin(true);
    setErrorMsg('');
    try {
      await addCoAdmin(newCoAdminUid, newCoAdminEmail);
      setNewCoAdminUid('');
      setNewCoAdminEmail('');
      await loadAdminRecords();
      notify(`Added co-admin ${newCoAdminEmail.toLowerCase()}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add co-admin.');
    } finally {
      setLoadingAdmin(false);
    }
  };

  if (!user) {
    return (
      <section className="py-24 min-h-[75vh] flex items-center justify-center px-6">
        <div className="max-w-sm w-full glass-panel rounded-[26px] p-8 sm:p-10 space-y-6 text-center">
          <h1 className="font-display text-2xl sm:text-3xl font-light tracking-[-0.02em] text-[#121417]">
            Admin
          </h1>
          <button
            type="button"
            onClick={onSignInGoogle}
            className="glass-btn-primary w-full rounded-full py-3.5 text-[11px] font-light uppercase tracking-[0.18em] transition-colors cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="py-24 min-h-[75vh] flex items-center justify-center px-6">
        <div className="max-w-sm w-full glass-panel rounded-[26px] p-8 sm:p-10 space-y-6 text-center">
          <h1 className="font-display text-2xl sm:text-3xl font-light tracking-[-0.02em] text-[#121417]">
            Access Denied
          </h1>
          <button
            type="button"
            onClick={onSignOut}
            className="glass-btn-secondary w-full rounded-full inline-flex items-center justify-center gap-2 px-5 py-3 text-xs cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </section>
    );
  }

  const orderCounts: Record<OrderFilterKey, number> = {
    new_order: orders.filter((o) => orderMatchesFilter(o, 'new_order')).length,
    payment_pending: orders.filter((o) => orderMatchesFilter(o, 'payment_pending')).length,
    in_progress: orders.filter((o) => orderMatchesFilter(o, 'in_progress')).length,
    completed: orders.filter((o) => orderMatchesFilter(o, 'completed')).length,
    delivered: orders.filter((o) => orderMatchesFilter(o, 'delivered')).length,
    cancelled: orders.filter((o) => orderMatchesFilter(o, 'cancelled')).length,
  };
  const filteredOrders = orders.filter((o) => orderMatchesFilter(o, orderFilter));

  return (
    <section className="py-14 md:py-20 min-h-[82vh]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Minimal Gallery Header */}
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-black/10 pb-6">
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#8A8A8A]">
              AK KALAKAR &middot; Admin Console
            </p>
            <h1 className="font-display text-3xl sm:text-[38px] font-light tracking-[-0.025em] text-[#171717]">
              Studio Control Room
            </h1>
            <p className="text-xs font-mono text-[#737373]">
              Signed in: <span className="text-[#171717]">{user.email}</span>
              {isPermanentOwner ? ' · Permanent Admin' : ' · Co-Admin'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingAdmin}
              onClick={handleSeedDatabase}
              className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 border border-[#E5E5E5] bg-white text-[11px] uppercase tracking-[0.12em] text-[#171717] hover:border-[#171717] transition-colors"
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Missing</span>
            </button>

            <button
              type="button"
              disabled={loadingAdmin}
              onClick={loadAdminRecords}
              aria-label="Refresh admin data"
              className="rounded-full p-2 border border-[#E5E5E5] bg-white text-[#525252] hover:text-[#171717] hover:border-[#171717] transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loadingAdmin ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 border border-[#E5E5E5] bg-white text-[11px] uppercase tracking-[0.12em] text-[#171717] hover:border-[#171717] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Focused Order KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'New Orders', value: orderCounts.new_order, tab: 'new_order' as OrderFilterKey },
            { label: 'Payment Pending', value: orderCounts.payment_pending, tab: 'payment_pending' as OrderFilterKey },
            { label: 'In Progress', value: orderCounts.in_progress, tab: 'in_progress' as OrderFilterKey },
            { label: 'Delivered', value: orderCounts.delivered, tab: 'delivered' as OrderFilterKey },
          ].map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setOrderFilter(stat.tab);
              }}
              className="text-left rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] hover:border-[#171717]/25 px-5 py-4 space-y-1 transition-colors"
            >
              <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#8A8A8A]">
                {stat.label}
              </p>
              <p className="font-mono text-2xl font-normal text-[#171717] tabular-nums">
                {stat.value}
              </p>
            </button>
          ))}
        </div>

        {actionMsg && (
          <div className="rounded-xl border border-[#171717]/20 bg-[#FAFAFA] px-4 py-3 text-xs text-[#171717] flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{actionMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#171717]/30 bg-[#F5F5F5] px-4 py-3 text-xs text-[#171717]"
          >
            {errorMsg}
          </div>
        )}

        {/* Streamlined Tab Bar (only active, useful tools) */}
        <div className="flex flex-wrap gap-2 border-b border-[#EFEFEF] pb-4">
          {(
            [
              ['orders', `Orders (${orders.length})`],
              ['content', 'Site Content'],
              ['catalog', `Catalog (${products.length})`],
              ['shipping', 'Shipping Rates'],
              ['controls', 'Access'],
            ] as [AdminTab, string][]
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`rounded-full px-4 py-2 text-[11px] uppercase tracking-[0.14em] border transition-colors whitespace-nowrap ${
                activeTab === tabKey
                  ? 'border-[#171717] bg-[#171717] text-white'
                  : 'border-[#E5E5E5] bg-white text-[#525252] hover:border-[#171717] hover:text-[#171717]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab: Orders */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {ORDER_FILTER_KEYS.map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setOrderFilter(filterKey)}
                    className={`rounded-full px-3.5 py-1.5 text-[10.5px] uppercase tracking-[0.12em] border transition-colors inline-flex items-center gap-1.5 ${
                      orderFilter === filterKey
                        ? 'border-[#171717] bg-[#171717] text-white'
                        : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#171717]'
                    }`}
                  >
                    <span>{ORDER_FILTER_LABELS[filterKey]}</span>
                    <span
                      className={`font-mono text-[10px] ${
                        orderFilter === filterKey ? 'text-white/75' : 'text-[#A3A3A3]'
                      }`}
                    >
                      {orderCounts[filterKey]}
                    </span>
                  </button>
                ))}
              </div>

              {orders.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv('ak-kalakar-orders.csv', [
                      ['Order ID', 'Status', 'Payment', '10s Review', 'Artwork', 'Total INR', 'Customer', 'Phone', 'Address'],
                      ...orders.map((o) => [
                        o.id,
                        o.status,
                        isOrderPaid(o) ? 'Paid' : 'Pending',
                        o.reviewReceived ? 'Received' : 'Pending',
                        o.productTitle,
                        String(o.totalPrice),
                        o.customerName,
                        o.customerPhone,
                        o.shippingAddress,
                      ]),
                    ])
                  }
                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-1.5 border border-[#E5E5E5] bg-white text-xs text-[#171717] hover:border-[#171717]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              )}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-10 text-center text-sm font-light text-[#737373]">
                No orders in {ORDER_FILTER_LABELS[orderFilter]}.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((order) => {
                  const loadedPhoto = orderPhotos[order.id];
                  const isManualShipping = order.shippingCharge === null;
                  const priceOnly =
                    typeof order.productPrice === 'number' && order.productPrice > 0
                      ? order.productPrice
                      : order.unitPrice;
                  const isBusyBill = generatingBillId === order.id;
                  const paid = isOrderPaid(order);
                  const isNewOrder = order.status === 'pending';
                  const isPaymentPending = order.status === 'payment_pending';
                  const isInProgress =
                    order.status === 'in_production' || order.status === 'confirmed';
                  const isCompleted = order.status === 'completed';
                  const isDelivered = order.status === 'delivered';
                  const isCancelled = order.status === 'cancelled';

                  return (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-[#EFEFEF] bg-white p-6 space-y-5"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#737373]">
                            <span className="text-[#171717] font-semibold bg-[#F5F5F5] px-2 py-0.5 rounded-md">
                              {order.id}
                            </span>

                            {isNewOrder && (
                              <span className="rounded-full bg-[#F5F5F5] text-[#171717] border border-black/15 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                NEW ORDER
                              </span>
                            )}
                            {isPaymentPending && (
                              <span className="rounded-full bg-[#F8F3EA] text-[#7A5618] border border-[#7A5618]/25 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                PAYMENT PENDING
                              </span>
                            )}
                            {paid && (
                              <span className="rounded-full bg-[#EBF4F0] text-[#1D5A44] border border-[#1D5A44]/25 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                PAID
                              </span>
                            )}
                            {isInProgress && (
                              <span className="rounded-full bg-[#EDF1F4] text-[#263E56] border border-[#263E56]/20 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                IN PROGRESS
                              </span>
                            )}
                            {isCompleted && (
                              <span className="rounded-full bg-[#EDF1F4] text-[#263E56] border border-[#263E56]/25 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                COMPLETED &amp; SHIPPED
                              </span>
                            )}
                            {isDelivered && (
                              <span className="rounded-full bg-[#EBF4F0] text-[#1D5A44] border border-[#1D5A44]/30 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                DELIVERED
                              </span>
                            )}
                            {isCancelled && (
                              <span className="rounded-full bg-[#F5F5F5] text-[#8A8A8A] border border-black/10 px-2.5 py-0.5 text-[10px] font-medium tracking-[0.12em]">
                                CANCELLED
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-medium text-[#171717]">
                            {order.productTitle} (Qty {order.quantity}) &mdash;{' '}
                            <span className="font-mono tabular-nums">
                              {isManualShipping
                                ? `${formatINR(priceOnly)} + Shipping`
                                : formatINR(order.totalPrice)}
                            </span>
                          </h3>
                          <p className="text-xs font-light text-[#525252]">
                            <span className="font-medium text-[#171717]">{order.customerName}</span>{' '}
                            &middot; <span className="font-mono">{order.customerPhone}</span>
                          </p>
                          <p className="text-xs font-light text-[#525252]">
                            {order.shippingAddress}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#737373]">
                            <span>Price: {formatINR(priceOnly)}</span>
                            <span aria-hidden="true">&middot;</span>
                            <span>
                              Shipping:{' '}
                              {order.shippingCharge === null
                                ? 'Manual confirmation'
                                : order.shippingCharge === undefined
                                  ? '—'
                                  : `${formatINR(order.shippingCharge)}${order.shippingZoneLabel ? ` (${order.shippingZoneLabel})` : ''}`}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
                          {/* Primary Stage Actions */}
                          <div className="flex flex-wrap items-center gap-2">
                            {(isNewOrder || isPaymentPending) && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleDownloadPendingBill(order)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 border border-[#171717] bg-white text-[#171717] text-xs font-medium hover:bg-[#F5F5F5] disabled:opacity-50 transition-colors"
                                >
                                  {isBusyBill ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Download Bill (QR)</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleSendPendingBillAndShift(order)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 bg-[#171717] text-white text-xs font-medium hover:bg-black disabled:opacity-50 transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {isNewOrder ? 'Send Bill on WhatsApp' : 'Resend Bill (QR)'}
                                  </span>
                                </button>
                              </>
                            )}

                            {isInProgress && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleDownloadPaidReceipt(order)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 border border-[#1D5A44]/40 bg-[#F4F9F6] text-[#1D5A44] text-xs font-medium hover:bg-[#EBF4F0] disabled:opacity-50 transition-colors"
                                >
                                  {isBusyBill ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Download Paid Receipt</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleSendPaidReceipt(order)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 bg-[#1D5A44] text-white text-xs font-medium hover:bg-[#164635] disabled:opacity-50 transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Send Paid Receipt</span>
                                </button>
                              </>
                            )}

                            {isCompleted && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleDownloadShippedCard(order)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 border border-[#263E56]/35 bg-[#F2F5F8] text-[#263E56] text-xs font-medium hover:bg-[#E6ECF2] disabled:opacity-50 transition-colors"
                                >
                                  {isBusyBill ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Download Shipped Card</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleSendShippedUpdate(order)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 bg-[#263E56] text-white text-xs font-medium hover:bg-[#1D3145] disabled:opacity-50 transition-colors"
                                >
                                  <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Send Shipped Update</span>
                                </button>
                              </>
                            )}

                            {isDelivered && (
                              <button
                                type="button"
                                disabled={loadingAdmin}
                                onClick={() => handleToggleReviewReceived(order)}
                                className={`rounded-full inline-flex items-center gap-1.5 px-4 py-2 border text-xs font-medium transition-colors ${
                                  order.reviewReceived
                                    ? 'border-[#1D5A44]/40 bg-[#EBF4F0] text-[#1D5A44] hover:bg-[#DCECE5]'
                                    : 'border-[#E5E5E5] bg-[#FAFAFA] text-[#525252] hover:border-[#171717] hover:text-[#171717]'
                                }`}
                              >
                                {order.reviewReceived ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>
                                  {order.reviewReceived
                                    ? '10s Review Received'
                                    : 'Mark 10s Review'}
                                </span>
                              </button>
                            )}
                          </div>

                          {/* Transition & Delete Controls */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(isNewOrder || isPaymentPending) && (
                              <button
                                type="button"
                                disabled={isBusyBill || loadingAdmin}
                                onClick={() => handleMoveToInProgressAndSendPaid(order)}
                                className="rounded-full inline-flex items-center gap-1 px-3 py-1 bg-[#1D5A44] text-white text-[11px] font-medium hover:bg-[#164635] disabled:opacity-50 transition-colors"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>In Progress (Paid)</span>
                              </button>
                            )}

                            {isInProgress && (
                              <button
                                type="button"
                                disabled={loadingAdmin}
                                onClick={() =>
                                  handleUpdateOrderStatus(
                                    order.id,
                                    'completed',
                                    { paymentStatus: 'paid', markPaidNow: false },
                                    `Order ${order.id} marked Completed & Shipped. You can now send the Shipped Update.`
                                  )
                                }
                                className="rounded-full inline-flex items-center gap-1 px-3 py-1 bg-[#263E56] text-white text-[11px] font-medium hover:bg-[#1D3145] transition-colors"
                              >
                                <Truck className="w-3 h-3" aria-hidden="true" />
                                <span>Mark Completed &amp; Shipped</span>
                              </button>
                            )}

                            {isCompleted && (
                              <>
                                <button
                                  type="button"
                                  disabled={loadingAdmin}
                                  onClick={() =>
                                    handleUpdateOrderStatus(
                                      order.id,
                                      'delivered',
                                      { paymentStatus: 'paid', markPaidNow: false },
                                      `Order ${order.id} marked Delivered.`
                                    )
                                  }
                                  className="rounded-full inline-flex items-center gap-1 px-3 py-1 bg-[#1D5A44] text-white text-[11px] font-medium hover:bg-[#164635] transition-colors"
                                >
                                  <PackageCheck className="w-3 h-3" aria-hidden="true" />
                                  <span>Mark Delivered</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleDownloadPaidReceipt(order)}
                                  className="rounded-full px-3 py-1 border border-[#E5E5E5] text-[11px] text-[#525252] hover:border-[#171717] hover:text-[#171717]"
                                >
                                  Paid Receipt
                                </button>
                              </>
                            )}

                            {isDelivered && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleDownloadPaidReceipt(order)}
                                  className="rounded-full px-3 py-1 border border-[#E5E5E5] text-[11px] text-[#525252] hover:border-[#171717] hover:text-[#171717]"
                                >
                                  Paid Receipt
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusyBill}
                                  onClick={() => handleDownloadShippedCard(order)}
                                  className="rounded-full px-3 py-1 border border-[#E5E5E5] text-[11px] text-[#525252] hover:border-[#171717] hover:text-[#171717]"
                                >
                                  Shipped Card
                                </button>
                              </>
                            )}

                            {isCancelled && (
                              <button
                                type="button"
                                disabled={loadingAdmin}
                                onClick={() =>
                                  handleUpdateOrderStatus(
                                    order.id,
                                    'pending',
                                    { paymentStatus: 'pending' },
                                    `Order ${order.id} restored to New Order.`
                                  )
                                }
                                className="rounded-full px-3 py-1 border border-[#E5E5E5] text-[11px] text-[#171717] hover:border-[#171717]"
                              >
                                Restore to New Order
                              </button>
                            )}

                            {!isCancelled && !isDelivered && (
                              <button
                                type="button"
                                disabled={loadingAdmin}
                                onClick={() =>
                                  requestConfirm(
                                    {
                                      title: `Cancel order ${order.id}?`,
                                      description: `This moves ${order.customerName}'s order (${order.productTitle}) to Cancelled. You can undo or restore it anytime.`,
                                      confirmLabel: 'Cancel Order',
                                      cancelLabel: 'Keep Order',
                                      tone: 'neutral',
                                    },
                                    async () => {
                                      const prevStatus = order.status;
                                      const prevPay = order.paymentStatus;
                                      await handleUpdateOrderStatus(
                                        order.id,
                                        'cancelled',
                                        undefined,
                                        `Order ${order.id} cancelled.`
                                      );
                                      showUndo(`Cancelled order ${order.id}.`, async () => {
                                        await updateOrderStatusAdmin(order.id, prevStatus, '', {
                                          paymentStatus: prevPay,
                                          markPaidNow: false,
                                        });
                                        await loadAdminRecords();
                                        notify(`Restored order ${order.id}.`);
                                      });
                                    }
                                  )
                                }
                                className="rounded-full px-3 py-1 border border-[#EFEFEF] text-[11px] text-[#8A8A8A] hover:text-[#171717]"
                              >
                                Cancel
                              </button>
                            )}

                            <button
                              type="button"
                              aria-label={`Delete order ${order.id}`}
                              onClick={() =>
                                requestConfirm(
                                  {
                                    title: `Delete order ${order.id}?`,
                                    description: `Are you sure you want to delete ${order.customerName}'s order (${order.productTitle}, ${formatINR(order.totalPrice)})? An Undo button will appear for 10 seconds.`,
                                    confirmLabel: 'Delete Order',
                                    cancelLabel: 'Keep',
                                    tone: 'danger',
                                  },
                                  () => handleDeleteOrderConfirmed(order)
                                )
                              }
                              className="rounded-full p-1.5 border border-[#EFEFEF] text-[#8A8A8A] hover:text-[#B91C1C] hover:border-[#B91C1C]/30 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Reference Photo Section (fetched on demand) */}
                      {order.hasReferencePhoto && (
                        <div className="border-t border-[#F3F3F3] pt-4 flex flex-wrap items-center gap-4">
                          {loadedPhoto ? (
                            <>
                              <img
                                src={loadedPhoto.dataUrl}
                                alt={`Reference for ${order.id}`}
                                className="w-20 h-20 rounded-xl object-cover border border-[#E5E5E5] bg-[#FAFAFA]"
                              />
                              <div className="space-y-1.5">
                                <p className="text-xs font-medium text-[#171717]">
                                  {loadedPhoto.fileName}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadOrderPhoto(order.id)}
                                  className="rounded-full inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#E5E5E5] bg-white text-[11px] text-[#171717] hover:border-[#171717]"
                                >
                                  <Download className="w-3 h-3" aria-hidden="true" />
                                  <span>Download Reference Photo</span>
                                </button>
                              </div>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={loadingPhotoId === order.id}
                              onClick={() => void handleLoadOrderPhoto(order)}
                              className="rounded-full inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#171717] hover:border-[#171717]"
                            >
                              {loadingPhotoId === order.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>
                                View Reference Photo
                                {order.customImageRef ? ` (${order.customImageRef})` : ''}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab: Editable Website Content (Menu, WhatsApp Number, 3D Studio, About) */}
        {activeTab === 'content' && (() => {
          const contentDraft: SiteContent = normalizeSiteContent(settingsDraft.content);
          const setField = (key: keyof SiteContent, value: string) => {
            setSettingsDraft((prev) => ({
              ...prev,
              content: {
                ...normalizeSiteContent(prev.content),
                [key]: value,
              },
            }));
          };

          const fieldGroups: Array<{
            heading: string;
            description: string;
            fields: Array<{ key: keyof SiteContent; label: string; multiline?: boolean; rows?: number }>;
          }> = [
            {
              heading: 'Menu, Brand & WhatsApp Enquiry',
              description: 'Controls the top navigation header and the artistic enquiry message.',
              fields: [
                { key: 'brandName', label: 'Brand Name' },
                { key: 'navStudioLabel', label: 'Studio Tab Label' },
                { key: 'navAboutLabel', label: 'About Tab Label' },
                { key: 'whatsappEnquiryText', label: 'WhatsApp Enquiry Message', multiline: true, rows: 3 },
              ],
            },
            {
              heading: '3D Studio Copy',
              description: 'Shown on the opening 3D mirror studio screen.',
              fields: [
                { key: 'studioTitle', label: 'Studio Headline' },
                { key: 'studioSubtitle', label: 'Studio Helper Subtitle' },
              ],
            },
            {
              heading: 'About Page Copy',
              description: 'Every line inside the Beyond the Reflection artist manifesto.',
              fields: [
                { key: 'aboutEyebrow', label: 'Eyebrow Label' },
                { key: 'aboutTitle', label: 'Main Title' },
                { key: 'aboutQuote', label: 'Opening Quote', multiline: true, rows: 2 },
                { key: 'aboutIntroLine', label: 'Intro Line Beside Photo' },
                { key: 'aboutParagraph1', label: 'Paragraph 1', multiline: true, rows: 3 },
                { key: 'aboutParagraph2', label: 'Paragraph 2', multiline: true, rows: 3 },
                { key: 'aboutParagraph3', label: 'Paragraph 3', multiline: true, rows: 3 },
                { key: 'aboutPerceptionHeading', label: 'Reflection Section Heading' },
                { key: 'aboutPerceptionBody', label: 'Reflection Section Body', multiline: true, rows: 3 },
                { key: 'aboutMediumHeading', label: 'Medium Heading' },
                { key: 'aboutMediumScript', label: 'Medium Script Title' },
                { key: 'aboutMediumSublabel', label: 'Medium Sub-label' },
                { key: 'aboutMediumBody', label: 'Medium Description', multiline: true, rows: 2 },
                { key: 'aboutPracticeHeading', label: 'Practice Heading' },
                { key: 'aboutPracticeWork', label: 'Practice — Work' },
                { key: 'aboutPracticeScale', label: 'Practice — Sizes / Scale' },
                { key: 'aboutPracticeDispatch', label: 'Practice — Dispatch' },
                { key: 'aboutClosingQuote', label: 'Closing Quote' },
                { key: 'aboutCtaLabel', label: 'Bottom Button Label' },
              ],
            },
          ];

          return (
            <form
              onSubmit={(e) => handleSaveSettings(e, 'Website content and WhatsApp number saved live.')}
              className="max-w-3xl space-y-6"
            >
              <div className="rounded-2xl border border-[#EFEFEF] bg-white p-6 sm:p-7 space-y-3">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-light text-[#171717]">
                    Studio WhatsApp Number
                  </h2>
                  <p className="text-xs font-light text-[#737373]">
                    Used by the top header WhatsApp button and customer order requests.
                  </p>
                </div>
                <input
                  type="text"
                  placeholder="91XXXXXXXXXX"
                  value={settingsDraft.whatsappNumber}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, whatsappNumber: e.target.value }))
                  }
                  className="w-full sm:w-80 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] px-3.5 py-2.5 text-sm font-mono text-[#171717] focus:outline-none focus:border-[#171717]"
                />
              </div>

              {fieldGroups.map((group) => (
                <div
                  key={group.heading}
                  className="rounded-2xl border border-[#EFEFEF] bg-white p-6 sm:p-7 space-y-4"
                >
                  <div className="space-y-1">
                    <h2 className="font-display text-2xl font-light text-[#171717]">
                      {group.heading}
                    </h2>
                    <p className="text-xs font-light text-[#737373]">{group.description}</p>
                  </div>
                  <div className="grid grid-cols-1 gap-4">
                    {group.fields.map((field) => (
                      <div key={field.key} className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[10.5px] uppercase tracking-[0.15em] text-[#8A8A8A]">
                            {field.label}
                          </label>
                          <span className="text-[10px] font-mono text-[#A3A3A3]">
                            {(settingsDraft.content?.[field.key] ?? contentDraft[field.key]).length}/
                            {SITE_CONTENT_LIMITS[field.key]}
                          </span>
                        </div>
                        {field.multiline ? (
                          <textarea
                            rows={field.rows || 3}
                            maxLength={SITE_CONTENT_LIMITS[field.key]}
                            value={settingsDraft.content?.[field.key] ?? contentDraft[field.key]}
                            onChange={(e) => setField(field.key, e.target.value)}
                            className="w-full rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] px-3.5 py-2.5 text-sm font-light text-[#171717] focus:outline-none focus:border-[#171717] resize-y"
                          />
                        ) : (
                          <input
                            type="text"
                            maxLength={SITE_CONTENT_LIMITS[field.key]}
                            value={settingsDraft.content?.[field.key] ?? contentDraft[field.key]}
                            onChange={(e) => setField(field.key, e.target.value)}
                            className="w-full rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] px-3.5 py-2.5 text-sm font-light text-[#171717] focus:outline-none focus:border-[#171717]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={loadingAdmin}
                  className="rounded-full px-6 py-3 bg-[#171717] text-white text-[11px] font-light uppercase tracking-[0.18em] hover:bg-black transition-colors disabled:opacity-50"
                >
                  Save Site Content
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm(
                      {
                        title: 'Reset website text to defaults?',
                        description:
                          'This replaces your edited draft fields with the original default copy. You can still Undo before or after saving.',
                        confirmLabel: 'Reset Copy',
                        tone: 'neutral',
                      },
                      async () => {
                        const prevContent = normalizeSiteContent(settingsDraft.content);
                        setSettingsDraft((prev) => ({
                          ...prev,
                          content: { ...DEFAULT_SITE_CONTENT },
                        }));
                        showUndo('Draft reset to default copy.', async () => {
                          setSettingsDraft((prev) => ({ ...prev, content: prevContent }));
                        });
                      }
                    )
                  }
                  className="rounded-full px-5 py-3 border border-[#E5E5E5] bg-white text-[11px] uppercase tracking-[0.16em] text-[#525252] hover:border-[#171717] hover:text-[#171717] transition-colors"
                >
                  Reset Defaults
                </button>
              </div>
            </form>
          );
        })()}

        {/* Tab: Catalog */}
        {activeTab === 'catalog' && (() => {
          const existingProductIds = new Set(products.map((p) => p.id));
          const missingBaselineProducts = INITIAL_PRODUCTS.filter(
            (base) => !existingProductIds.has(base.id)
          );
          return (
          <div className="space-y-8">
            {missingBaselineProducts.length > 0 && (
              <div className="rounded-2xl border border-[#7A5618]/25 bg-[#FBF7F0] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#7A5618]">
                    Missing Default Artwork
                  </p>
                  <p className="text-sm font-light text-[#171717]">
                    {missingBaselineProducts.map((m) => m.title).join(', ')}{' '}
                    {missingBaselineProducts.length === 1 ? 'is' : 'are'} currently missing from your live catalog.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {missingBaselineProducts.map((base) => (
                    <button
                      key={base.id}
                      type="button"
                      disabled={loadingAdmin}
                      onClick={() => void handleRestoreBaselineProduct(base)}
                      className="rounded-full inline-flex items-center gap-1.5 px-4 py-2 bg-[#171717] text-white text-xs font-medium hover:bg-black disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Restore {base.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {editingProduct && (
              <form
                onSubmit={handleSaveEditedProduct}
                className="rounded-2xl border border-[#171717]/30 bg-[#FAFAFA] p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-light text-[#171717]">
                    Editing: {editingProduct.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    aria-label="Close editor"
                    className="p-1.5 text-[#737373] hover:text-[#171717]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <input
                    type="text"
                    required
                    value={editingProduct.title}
                    onChange={(e) =>
                      setEditingProduct((p) => (p ? { ...p, title: e.target.value } : null))
                    }
                    placeholder="Title"
                    className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717]"
                  />
                  <input
                    type="text"
                    required
                    value={editingProduct.subtitle}
                    onChange={(e) =>
                      setEditingProduct((p) => (p ? { ...p, subtitle: e.target.value } : null))
                    }
                    placeholder="Subtitle / Provenance"
                    className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717]"
                  />
                  <input
                    type="text"
                    required
                    value={editingProduct.dimensions}
                    onChange={(e) =>
                      setEditingProduct((p) => (p ? { ...p, dimensions: e.target.value } : null))
                    }
                    placeholder="Dimensions"
                    className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717]"
                  />
                  <input
                    type="text"
                    required
                    value={editingProduct.medium}
                    onChange={(e) =>
                      setEditingProduct((p) => (p ? { ...p, medium: e.target.value } : null))
                    }
                    placeholder="Medium"
                    className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717]"
                  />
                  <input
                    type="text"
                    required
                    value={editingProduct.imageUrl}
                    onChange={(e) =>
                      setEditingProduct((p) => (p ? { ...p, imageUrl: e.target.value } : null))
                    }
                    placeholder="Image URL"
                    className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-xs font-mono text-[#171717] md:col-span-2"
                  />
                  <textarea
                    rows={3}
                    required
                    value={editingProduct.description}
                    onChange={(e) =>
                      setEditingProduct((p) => (p ? { ...p, description: e.target.value } : null))
                    }
                    placeholder="Description"
                    className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717] md:col-span-2"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={loadingAdmin}
                    className="rounded-full px-5 py-2.5 bg-[#171717] text-white text-xs uppercase tracking-[0.14em]"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="rounded-full px-5 py-2.5 border border-[#E5E5E5] bg-white text-xs text-[#525252]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[#EFEFEF] bg-white p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={optimizeAssetUrl(p.imageUrl)}
                      alt={p.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover bg-[#F3F3F3] shrink-0"
                    />
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-[10.5px] font-mono text-[#8A8A8A]">
                        <span>{p.dimensions}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span>{p.available ? 'Available' : 'Paused'}</span>
                      </div>
                      <h3 className="text-sm font-medium text-[#171717]">{p.title}</h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-mono text-[#8A8A8A]">₹</span>
                      <input
                        key={`${p.id}-${p.currentPrice}`}
                        type="number"
                        aria-label={`Price for ${p.title}`}
                        defaultValue={p.currentPrice}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== p.currentPrice) {
                            handleQuickPriceUpdate(p, e.target.value);
                          }
                        }}
                        className="w-24 rounded-full bg-[#FAFAFA] border border-[#E5E5E5] px-3 py-1.5 text-xs font-mono text-[#171717] tabular-nums focus:outline-none focus:border-[#171717]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingProduct(p)}
                      aria-label={`Edit ${p.title}`}
                      className="rounded-full p-2 border border-[#E5E5E5] text-[#525252] hover:text-[#171717] hover:border-[#171717]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(p)}
                      className="rounded-full px-3 py-1.5 border border-[#E5E5E5] text-xs text-[#171717] hover:border-[#171717]"
                    >
                      {p.available ? 'Pause' : 'Restore'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        requestConfirm(
                          {
                            title: `Delete "${p.title}"?`,
                            description: `This removes ${p.title} (${formatINR(p.currentPrice)}) from your 3D studio and live catalog. An Undo popup will appear for 10 seconds if you delete it by mistake.`,
                            confirmLabel: 'Delete Artwork',
                            cancelLabel: 'Keep Artwork',
                            tone: 'danger',
                          },
                          () => handleDeleteProductConfirmed(p)
                        )
                      }
                      aria-label={`Delete ${p.title}`}
                      className="rounded-full p-2 border border-[#EFEFEF] text-[#8A8A8A] hover:text-[#B91C1C] hover:border-[#B91C1C]/30 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateProduct}
              className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-6 space-y-5"
            >
              <h3 className="font-display text-2xl font-light text-[#171717]">Add New Artwork</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <input
                  type="text"
                  required
                  placeholder="Artwork Title"
                  value={newProduct.title}
                  onChange={(e) => setNewProduct((p) => ({ ...p, title: e.target.value }))}
                  className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717]"
                />
                <input
                  type="number"
                  required
                  min={500}
                  placeholder="Base Price (INR)"
                  value={newProduct.basePrice}
                  onChange={(e) =>
                    setNewProduct((p) => ({ ...p, basePrice: Number(e.target.value) }))
                  }
                  className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm font-mono text-[#171717]"
                />
                <input
                  type="text"
                  placeholder="Dimensions (e.g. 12 × 12 in)"
                  value={newProduct.dimensions}
                  onChange={(e) => setNewProduct((p) => ({ ...p, dimensions: e.target.value }))}
                  className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717]"
                />
                <input
                  type="text"
                  placeholder="Subtitle / Provenance"
                  value={newProduct.subtitle}
                  onChange={(e) => setNewProduct((p) => ({ ...p, subtitle: e.target.value }))}
                  className="rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2.5 text-sm text-[#171717] md:col-span-3"
                />
              </div>
              <button
                type="submit"
                disabled={loadingAdmin}
                className="rounded-full inline-flex items-center gap-2 px-5 py-2.5 bg-[#171717] text-white text-[11px] uppercase tracking-[0.16em] hover:bg-black"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Publish Artwork</span>
              </button>
            </form>
          </div>
          );
        })()}

        {/* Tab: Editable Zone Shipping Rates */}
        {activeTab === 'shipping' && (() => {
          const activeRates: ShippingRateTable = normalizeShippingRates(settingsDraft.shippingRates);
          const updateRate = (zoneId: ShippingZoneId, sizeId: '8x8' | '12x12' | '16x16', raw: string) => {
            const parsed = raw === '' ? 0 : Math.max(0, Math.min(50000, Math.round(Number(raw) || 0)));
            const next = cloneShippingRates(activeRates);
            next[zoneId][sizeId] = parsed;
            setSettingsDraft((s) => ({ ...s, shippingRates: next }));
          };
          return (
            <form
              onSubmit={(e) => handleSaveSettings(e, 'Shipping rates saved.')}
              className="max-w-3xl rounded-2xl border border-[#EFEFEF] bg-white p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-light text-[#171717]">
                  Zone Shipping Rates (INR)
                </h2>
                <p className="text-xs font-light text-[#737373]">
                  Used during checkout based on customer PIN code. Unknown PIN codes ask for manual WhatsApp confirmation.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFEFEF] text-[10.5px] uppercase tracking-[0.14em] text-[#8A8A8A]">
                      <th className="py-3 pr-4 font-normal">Delivery Zone</th>
                      {MIRROR_SIZE_ORDER.map((sizeId) => (
                        <th key={sizeId} className="py-3 px-2 font-normal">
                          <span className="block text-[#171717] font-medium">
                            {sizeId.replace('x', '×')} inch
                          </span>
                          <span className="block text-[9.5px] normal-case tracking-normal text-[#8A8A8A] mt-0.5">
                            Packed: {INTERNAL_PACKAGE_DIMENSIONS[sizeId].internalLabel}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F3F3]">
                    {SHIPPING_ZONE_ORDER.map((zoneId) => (
                      <tr key={zoneId}>
                        <td className="py-3 pr-4 text-sm text-[#171717] font-normal whitespace-nowrap">
                          {SHIPPING_ZONE_LABELS[zoneId]}
                        </td>
                        {MIRROR_SIZE_ORDER.map((sizeId) => (
                          <td key={sizeId} className="py-2.5 px-2">
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#8A8A8A]">
                                ₹
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={50000}
                                aria-label={`${SHIPPING_ZONE_LABELS[zoneId]} ${sizeId} shipping charge`}
                                value={activeRates[zoneId][sizeId]}
                                onChange={(e) => updateRate(zoneId, sizeId, e.target.value)}
                                className="w-28 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] pl-7 pr-3 py-2 text-sm font-mono text-[#171717] focus:outline-none focus:border-[#171717]"
                              />
                            </div>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={loadingAdmin}
                  className="rounded-full px-6 py-3 bg-[#171717] text-white text-[11px] font-light uppercase tracking-[0.18em] hover:bg-black transition-colors"
                >
                  Save Shipping Rates
                </button>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm(
                      {
                        title: 'Reset shipping rates to defaults?',
                        description:
                          'All zone shipping charges in your draft will reset to studio defaults. You can Undo immediately.',
                        confirmLabel: 'Reset Rates',
                        tone: 'neutral',
                      },
                      async () => {
                        const prevRates = normalizeShippingRates(settingsDraft.shippingRates);
                        setSettingsDraft((s) => ({
                          ...s,
                          shippingRates: cloneShippingRates(DEFAULT_SHIPPING_RATES),
                        }));
                        showUndo('Shipping rates reset to defaults.', async () => {
                          setSettingsDraft((s) => ({ ...s, shippingRates: prevRates }));
                        });
                      }
                    )
                  }
                  className="rounded-full px-5 py-3 border border-[#E5E5E5] bg-white text-[11px] uppercase tracking-[0.16em] text-[#525252] hover:border-[#171717] hover:text-[#171717] transition-colors"
                >
                  Reset Defaults
                </button>
              </div>
            </form>
          );
        })()}

        {/* Tab: Access */}
        {activeTab === 'controls' && (
          <div className="max-w-xl">
            <div className="rounded-2xl border border-[#EFEFEF] bg-[#FAFAFA] p-6 space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[#171717]">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <h2 className="font-display text-xl font-light">Permanent Admin Emails</h2>
                </div>
                <p className="text-xs font-light text-[#737373] leading-relaxed">
                  Hard-locked in studio security rules. Signing in with either verified Google email grants full control panel access.
                </p>
              </div>

              <div className="space-y-2.5">
                {BOOTSTRAPPED_ADMIN_EMAILS.map((email, idx) => (
                  <div
                    key={email}
                    className="rounded-xl border border-[#E5E5E5] bg-white px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-[#171717] truncate">{email}</p>
                      <p className="text-[10.5px] uppercase tracking-[0.14em] text-[#8A8A8A] mt-0.5">
                        {idx === 0 ? 'Permanent Primary Owner' : 'Permanent Studio Admin'}
                      </p>
                    </div>
                    <ShieldCheck className="w-4 h-4 text-[#171717] shrink-0" aria-hidden="true" />
                  </div>
                ))}
              </div>

              {coAdmins.length > 0 && (
                <div className="border-t border-[#E5E5E5] pt-4 space-y-2.5">
                  <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#8A8A8A]">
                    Additional Co-Admins
                  </p>
                  {coAdmins.map((admin) => (
                    <div
                      key={admin.uid}
                      className="rounded-xl border border-[#E5E5E5] bg-white px-4 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-[#171717] truncate">{admin.email}</p>
                        <p className="font-mono text-[10px] text-[#8A8A8A] truncate">
                          UID: {admin.uid}
                        </p>
                      </div>
                      {isPermanentOwner && (
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm(
                              {
                                title: `Remove co-admin ${admin.email}?`,
                                description:
                                  'They will lose Admin Console access immediately. You can restore them using the Undo button.',
                                confirmLabel: 'Remove Co-Admin',
                                cancelLabel: 'Keep',
                                tone: 'danger',
                              },
                              () => handleRemoveCoAdminConfirmed(admin)
                            )
                          }
                          aria-label={`Remove ${admin.email}`}
                          className="p-1.5 text-[#737373] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {isPermanentOwner && (
                <form
                  onSubmit={handleAddCoAdmin}
                  className="border-t border-[#E5E5E5] pt-4 space-y-2.5"
                >
                  <p className="text-[10.5px] uppercase tracking-[0.16em] text-[#8A8A8A] flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delegate Co-Admin Access</span>
                  </p>
                  <input
                    type="email"
                    required
                    placeholder="co-admin@gmail.com"
                    value={newCoAdminEmail}
                    onChange={(e) => setNewCoAdminEmail(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2 text-xs text-[#171717]"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Firebase Auth UID"
                    value={newCoAdminUid}
                    onChange={(e) => setNewCoAdminUid(e.target.value)}
                    className="w-full rounded-xl bg-white border border-[#E5E5E5] px-3.5 py-2 text-xs font-mono text-[#171717]"
                  />
                  <button
                    type="submit"
                    disabled={loadingAdmin}
                    className="w-full rounded-full py-2.5 bg-[#171717] text-white text-[11px] uppercase tracking-[0.16em] hover:bg-black transition-colors"
                  >
                    Register Co-Admin
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Offscreen high-res UPI QR canvas used when generating Admin Pending Bill PNGs */}
      <div
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 pointer-events-none opacity-0"
      >
        <QRCodeCanvas
          ref={qrBillCanvasRef}
          value={activeQrValue}
          size={320}
          level="M"
          marginSize={2}
          bgColor="#FFFFFF"
          fgColor="#121417"
        />
      </div>
      <ConfirmActionModal
        dialog={confirmDialog}
        busy={confirmBusy}
        onCancel={() => !confirmBusy && setConfirmDialog(null)}
      />

      <UndoToastBar
        toast={undoToast}
        onDismiss={() => setUndoToast(null)}
      />
    </section>
  );
};
