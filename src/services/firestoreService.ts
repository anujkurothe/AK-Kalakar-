import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  auth,
  db,
  handleFirestoreError,
  isBootstrappedAdminEmail,
  OperationType,
} from '../firebase';
import {
  DEFAULT_SITE_SETTINGS,
  INITIAL_CERTIFICATES,
  INITIAL_PRICING_HISTORY,
  INITIAL_PRODUCTS,
  RETIRED_ARTWORK_IDS,
} from '../data/catalog';
import type {
  AdminRecord,
  Certificate,
  CollectorSubscriber,
  Order,
  OrderHandlingMode,
  OrderStatus,
  PaymentStatus,
  PricingHistoryEntry,
  Product,
  SiteSettings,
} from '../types';
import {
  calculateNextEditionPrice,
  generateCertificateSerial,
  generateVerificationHash,
} from '../utils/pricing';
import { normalizeShippingRates } from '../utils/shipping';
import { normalizeSiteContent } from '../utils/siteContent';
import {
  chunkDataUrl,
  formatSequentialOrderId,
  MAX_PHOTO_CHUNKS,
  PHOTO_CHUNK_SIZE,
  reassembleDataUrl,
} from '../utils/orderFlow';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  return cleaned.length > 0 ? cleaned : `id-${Date.now()}`;
}

function clampStr(val: string, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrappedAdminEmail(user.email)) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      return INITIAL_PRODUCTS;
    }
    const mapped = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          title: String(data.title || ''),
          subtitle: String(data.subtitle || ''),
          collection:
            data.collection === 'limited'
              ? 'limited'
              : data.collection === 'sold'
              ? 'sold'
              : 'signature',
          description: String(data.description || ''),
          dimensions: String(data.dimensions || ''),
          medium: String(data.medium || ''),
          imageUrl: String(data.imageUrl || ''),
          basePrice: Number(data.basePrice || 0),
          currentPrice: Number(data.currentPrice || 0),
          maxEditions: Number(data.maxEditions || 0),
          soldEditions: Number(data.soldEditions || 0),
          available: Boolean(data.available),
          launchOfferEligible: Boolean(data.launchOfferEligible),
          sortOrder: Number(data.sortOrder || 0),
          updatedAt: toIsoString(data.updatedAt),
        } satisfies Product;
      })
      .filter((p) => !RETIRED_ARTWORK_IDS.has(p.id));
    return mapped.length > 0 ? mapped : INITIAL_PRODUCTS;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPricingHistory(): Promise<PricingHistoryEntry[]> {
  const path = 'pricingHistory';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) {
      return INITIAL_PRICING_HISTORY;
    }
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        productId: String(data.productId || ''),
        productTitle: String(data.productTitle || ''),
        editionNumber: Number(data.editionNumber || 0),
        previousPrice: Number(data.previousPrice || 0),
        newPrice: Number(data.newPrice || 0),
        reason: data.reason || 'initial_release',
        orderId: String(data.orderId || ''),
        recordedBy: String(data.recordedBy || ''),
        createdAt: toIsoString(data.createdAt),
      } satisfies PricingHistoryEntry;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  const path = 'siteSettings/launchOffer';
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'launchOffer'));
    if (!snap.exists()) {
      return DEFAULT_SITE_SETTINGS;
    }
    const data = snap.data();
    const mode: OrderHandlingMode =
      data.orderHandlingMode === 'whatsapp_only' || data.orderHandlingMode === 'registry_only'
        ? data.orderHandlingMode
        : 'both';
    return {
      id: String(data.id || 'launchOffer'),
      launchOfferActive: Boolean(data.launchOfferActive),
      launchOfferPrice: Number(data.launchOfferPrice ?? 1600),
      launchOfferCode: String(data.launchOfferCode || 'AK1600'),
      launchOfferTitle: String(data.launchOfferTitle || 'Founders Studio Allocation'),
      launchOfferSlotsRemaining: Number(data.launchOfferSlotsRemaining ?? 14),
      whatsappNumber: String(data.whatsappNumber || '919876543210'),
      enableLimitedEditions: data.enableLimitedEditions !== false,
      enableCustomStudio: data.enableCustomStudio !== false,
      enableCollectorsList: data.enableCollectorsList !== false,
      enableCertificates: data.enableCertificates !== false,
      enableFogIntro: data.enableFogIntro !== false,
      orderHandlingMode: mode,
      editionEscalationPercent: Math.max(
        0,
        Math.min(100, Number(data.editionEscalationPercent ?? 25))
      ),
      autoIssueCertificate: data.autoIssueCertificate !== false,
      maintenanceBanner: String(data.maintenanceBanner || ''),
      shippingRates: normalizeShippingRates(data.shippingRates),
      content: normalizeSiteContent(data.content as Record<string, unknown> | undefined),
      updatedAt: toIsoString(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCertificateBySerial(serial: string): Promise<Certificate | null> {
  const cleanId = sanitizeId(serial.trim().toUpperCase());
  const path = `certificates/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'certificates', cleanId));
    if (!snap.exists()) {
      const specimen = INITIAL_CERTIFICATES.find((c) => c.serialNumber === cleanId);
      return specimen || null;
    }
    const data = snap.data();
    return {
      id: String(data.id || snap.id),
      serialNumber: String(data.serialNumber || snap.id),
      productId: String(data.productId || ''),
      productTitle: String(data.productTitle || ''),
      editionNumber: Number(data.editionNumber || 1),
      maxEditions: Number(data.maxEditions || 10),
      collectorName: String(data.collectorName || ''),
      orderId: String(data.orderId || ''),
      verificationHash: String(data.verificationHash || ''),
      dimensions: String(data.dimensions || ''),
      medium: String(data.medium || ''),
      status: data.status === 'revoked' ? 'revoked' : 'valid',
      issuedAt: toIsoString(data.issuedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapOrderDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapOrderDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAllOrdersAdmin(
  onOrders: (orders: Order[]) => void,
  onError: (message: string) => void
): () => void {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onOrders(snap.docs.map((d) => mapOrderDoc(d.id, d.data())));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(
          wrapped instanceof Error ? wrapped.message : 'Unable to sync live orders.'
        );
      }
    }
  );
}

export async function fetchAllCertificatesAdmin(): Promise<Certificate[]> {
  const path = 'certificates';
  try {
    const q = query(collection(db, path), orderBy('issuedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) {
      return INITIAL_CERTIFICATES;
    }
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        serialNumber: String(data.serialNumber || d.id),
        productId: String(data.productId || ''),
        productTitle: String(data.productTitle || ''),
        editionNumber: Number(data.editionNumber || 1),
        maxEditions: Number(data.maxEditions || 10),
        collectorName: String(data.collectorName || ''),
        orderId: String(data.orderId || ''),
        verificationHash: String(data.verificationHash || ''),
        dimensions: String(data.dimensions || ''),
        medium: String(data.medium || ''),
        status: data.status === 'revoked' ? 'revoked' : 'valid',
        issuedAt: toIsoString(data.issuedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapOrderDoc(id: string, data: Record<string, unknown>): Order {
  const shippingChargeVal =
    data.shippingCharge === null
      ? null
      : typeof data.shippingCharge === 'number'
        ? data.shippingCharge
        : undefined;
  return {
    id: String(data.id || id),
    userId: String(data.userId || ''),
    customerName: String(data.customerName || ''),
    customerEmail: String(data.customerEmail || ''),
    customerPhone: String(data.customerPhone || ''),
    shippingAddress: String(data.shippingAddress || ''),
    orderType: (data.orderType as Order['orderType']) || 'signature',
    productId: String(data.productId || ''),
    productTitle: String(data.productTitle || ''),
    quantity: Number(data.quantity || 1),
    customSize: String(data.customSize || ''),
    customFinish: String(data.customFinish || ''),
    customLighting: String(data.customLighting || ''),
    customNotes: String(data.customNotes || ''),
    customImageRef: String(data.customImageRef || ''),
    unitPrice: Number(data.unitPrice || 0),
    discountAmount: Number(data.discountAmount || 0),
    totalPrice: Number(data.totalPrice || 0),
    productPrice:
      typeof data.productPrice === 'number' ? data.productPrice : undefined,
    shippingCharge: shippingChargeVal,
    shippingZoneLabel:
      data.shippingZoneLabel === null
        ? null
        : typeof data.shippingZoneLabel === 'string'
          ? data.shippingZoneLabel
          : undefined,
    pinCode: typeof data.pinCode === 'string' ? data.pinCode : undefined,
    city: typeof data.city === 'string' ? data.city : undefined,
    state: typeof data.state === 'string' ? data.state : undefined,
    completeAddress:
      typeof data.completeAddress === 'string' ? data.completeAddress : undefined,
    hasReferencePhoto: Boolean(data.hasReferencePhoto),
    photoChunkCount:
      typeof data.photoChunkCount === 'number' ? data.photoChunkCount : undefined,
    photoMimeType:
      typeof data.photoMimeType === 'string' ? data.photoMimeType : undefined,
    launchOfferApplied: Boolean(data.launchOfferApplied),
    status: (data.status as OrderStatus) || 'pending',
    paymentStatus:
      data.paymentStatus === 'paid' || data.paymentStatus === 'pending'
        ? data.paymentStatus
        : undefined,
    paidAt:
      data.paidAt instanceof Timestamp
        ? data.paidAt.toDate().toISOString()
        : typeof data.paidAt === 'string'
          ? data.paidAt
          : null,
    reviewReceived: Boolean(data.reviewReceived),
    reviewReceivedAt:
      data.reviewReceivedAt instanceof Timestamp
        ? data.reviewReceivedAt.toDate().toISOString()
        : typeof data.reviewReceivedAt === 'string'
          ? data.reviewReceivedAt
          : null,
    certificateId: String(data.certificateId || ''),
    whatsappDispatched: Boolean(data.whatsappDispatched),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

/**
 * Atomically allocates the next sequential studio Order ID (AK-001, AK-002, ...).
 * Creates counters/orders with nextNumber = 2 on the very first order (returning AK-001).
 */
export async function allocateNextSequentialOrderId(): Promise<string> {
  const path = 'counters/orders';
  const counterRef = doc(db, 'counters', 'orders');
  try {
    const seq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, {
          nextNumber: 2,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const raw = Number(snap.data()?.nextNumber);
      const current = Number.isFinite(raw) && raw >= 2 ? Math.floor(raw) : 2;
      tx.update(counterRef, {
        nextNumber: current + 1,
        updatedAt: serverTimestamp(),
      });
      return current;
    });
    return formatSequentialOrderId(seq, 'AK');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SubmitCustomerOrderParams {
  orderId?: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  pinCode: string;
  city: string;
  state: string;
  completeAddress: string;
  orderType: Order['orderType'];
  productId: string;
  productTitle: string;
  quantity: number;
  customSize: string;
  customFinish: string;
  customLighting: string;
  customNotes: string;
  productPrice: number;
  shippingCharge: number | null;
  shippingZoneLabel: string | null;
  totalPrice: number;
  referencePhotoDataUrl?: string | null;
  referencePhotoFileName?: string;
  referencePhotoMimeType?: string;
}

/**
 * Saves a customer order (using caller-supplied instant Order ID to avoid blocking
 * counter transactions, or allocating a sequential ID when omitted) and stores the
 * uploaded original-quality reference photo in admin-only chunk docs under
 * /orders/{orderId}/photoChunks/{index}. Single-chunk photos commit atomically with
 * the order in one roundtrip; multi-chunk photos upload in parallel batches of 4.
 */
export async function submitCustomerOrderWithPhoto(
  params: SubmitCustomerOrderParams
): Promise<{ orderId: string; photoSaved: boolean }> {
  // Prefer live Firebase Auth state so incoming().userId ALWAYS satisfies firestore.rules
  const effectiveUserId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : 'guest';

  let orderId: string;
  if (params.orderId && params.orderId.trim()) {
    orderId = sanitizeId(params.orderId.trim().toUpperCase());
  } else {
    try {
      orderId = await allocateNextSequentialOrderId();
    } catch (err) {
      // Fallback unique ID so transient counter contention or permissions never drop a real order
      console.warn('Sequential order counter fallback engaged:', err);
      orderId = sanitizeId(
        `AK-${Date.now().toString(36).toUpperCase().slice(-6)}-${Math.random()
          .toString(36)
          .slice(2, 5)
          .toUpperCase()}`
      );
    }
  }
  const path = `orders/${orderId}`;

  const rawDataUrl = params.referencePhotoDataUrl || '';
  const chunks = rawDataUrl ? chunkDataUrl(rawDataUrl, PHOTO_CHUNK_SIZE) : [];
  if (chunks.length > MAX_PHOTO_CHUNKS) {
    throw new Error('Reference photo is too large to save. Please upload an image under 10 MB.');
  }

  const hasPhoto = chunks.length > 0;
  const cleanFileName = clampStr(params.referencePhotoFileName || 'reference-photo.jpg', 120);
  const rawMime = clampStr(params.referencePhotoMimeType || 'image/jpeg', 64);
  const cleanMimeType = rawMime.length >= 5 ? rawMime : 'image/jpeg';

  const orderRef = doc(db, 'orders', orderId);
  const orderPayload = {
    id: orderId,
    userId: effectiveUserId,
    customerName: clampStr(params.customerName, 100),
    customerEmail: clampStr(params.customerEmail, 160),
    customerPhone: clampStr(params.customerPhone, 32),
    shippingAddress: clampStr(params.shippingAddress, 400),
    pinCode: clampStr(params.pinCode, 12),
    city: clampStr(params.city, 80),
    state: clampStr(params.state, 80),
    completeAddress: clampStr(params.completeAddress, 320),
    orderType: params.orderType,
    productId: clampStr(params.productId, 64) || 'custom-artwork',
    productTitle: clampStr(params.productTitle, 120),
    quantity: Math.min(20, Math.max(1, Math.round(params.quantity))),
    customSize: clampStr(params.customSize, 40),
    customFinish: clampStr(params.customFinish, 40),
    customLighting: clampStr(params.customLighting, 40),
    customNotes: clampStr(params.customNotes, 400),
    customImageRef: hasPhoto ? cleanFileName : '',
    unitPrice: Math.max(1, Math.round(params.productPrice)),
    productPrice: Math.max(0, Math.round(params.productPrice)),
    shippingCharge:
      params.shippingCharge === null ? null : Math.max(0, Math.round(params.shippingCharge)),
    shippingZoneLabel: params.shippingZoneLabel
      ? clampStr(params.shippingZoneLabel, 80)
      : null,
    discountAmount: 0,
    totalPrice: Math.max(0, Math.round(params.totalPrice)),
    hasReferencePhoto: hasPhoto,
    photoChunkCount: chunks.length,
    photoMimeType: hasPhoto ? cleanMimeType : '',
    launchOfferApplied: false,
    status: 'pending',
    certificateId: '',
    whatsappDispatched: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  // Single-chunk photo: commit order + photo together in 1 atomic writeBatch roundtrip
  if (chunks.length === 1) {
    try {
      const batch = writeBatch(db);
      batch.set(orderRef, orderPayload);
      batch.set(doc(db, 'orders', orderId, 'photoChunks', '0'), {
        chunkIndex: 0,
        totalChunks: 1,
        mimeType: cleanMimeType,
        fileName: cleanFileName,
        data: chunks[0],
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return { orderId, photoSaved: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  try {
    await setDoc(orderRef, orderPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  let photoSaved = false;
  if (chunks.length > 1) {
    try {
      const CONCURRENCY = 4;
      for (let start = 0; start < chunks.length; start += CONCURRENCY) {
        const end = Math.min(chunks.length, start + CONCURRENCY);
        const batchPromises: Array<Promise<void>> = [];
        for (let i = start; i < end; i += 1) {
          batchPromises.push(
            setDoc(doc(db, 'orders', orderId, 'photoChunks', String(i)), {
              chunkIndex: i,
              totalChunks: chunks.length,
              mimeType: cleanMimeType,
              fileName: cleanFileName,
              data: chunks[i],
              createdAt: serverTimestamp(),
            })
          );
        }
        await Promise.all(batchPromises);
      }
      photoSaved = true;
    } catch (error) {
      // Order document is already safely persisted for Admin; do not abort WhatsApp confirmation
      console.error('Order saved, but reference photo chunk upload failed:', error);
      photoSaved = false;
    }
  }

  return { orderId, photoSaved };
}

/**
 * Fetches and reassembles a customer's original-quality reference photo on demand
 * inside the Admin Console.
 */
export async function fetchOrderReferencePhotoAdmin(
  orderId: string
): Promise<{ dataUrl: string; fileName: string; mimeType: string } | null> {
  const cleanOrderId = sanitizeId(orderId);
  const path = `orders/${cleanOrderId}/photoChunks`;
  try {
    const q = query(
      collection(db, 'orders', cleanOrderId, 'photoChunks'),
      limit(MAX_PHOTO_CHUNKS)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const chunks = snap.docs.map((d) => {
      const data = d.data();
      return {
        chunkIndex: Number(data.chunkIndex ?? d.id),
        data: String(data.data || ''),
        fileName: String(data.fileName || `${cleanOrderId}-photo.jpg`),
        mimeType: String(data.mimeType || 'image/jpeg'),
      };
    });
    const dataUrl = reassembleDataUrl(chunks);
    if (!dataUrl) return null;
    return {
      dataUrl,
      fileName: chunks[0].fileName,
      mimeType: chunks[0].mimeType,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrderInFirestore(
  orderInput: Omit<Order, 'id' | 'status' | 'certificateId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const orderId = sanitizeId(`AKK-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
  const effectiveUserId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : 'guest';
  const path = `orders/${orderId}`;
  try {
    await setDoc(doc(db, 'orders', orderId), {
      id: orderId,
      userId: effectiveUserId,
      customerName: clampStr(orderInput.customerName, 100),
      customerEmail: clampStr(orderInput.customerEmail, 160),
      customerPhone: clampStr(orderInput.customerPhone, 32),
      shippingAddress: clampStr(orderInput.shippingAddress, 400),
      orderType: orderInput.orderType,
      productId: clampStr(orderInput.productId, 64) || 'custom-artwork',
      productTitle: clampStr(orderInput.productTitle, 120),
      quantity: Math.min(20, Math.max(1, Math.round(orderInput.quantity))),
      customSize: clampStr(orderInput.customSize, 40),
      customFinish: clampStr(orderInput.customFinish, 40),
      customLighting: clampStr(orderInput.customLighting, 40),
      customNotes: clampStr(orderInput.customNotes, 400),
      customImageRef: clampStr(orderInput.customImageRef, 200),
      unitPrice: Math.max(1, Math.round(orderInput.unitPrice)),
      discountAmount: Math.max(0, Math.round(orderInput.discountAmount)),
      totalPrice: Math.max(0, Math.round(orderInput.totalPrice)),
      launchOfferApplied: Boolean(orderInput.launchOfferApplied),
      status: 'pending',
      certificateId: '',
      whatsappDispatched: Boolean(orderInput.whatsappDispatched),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Non-destructive studio restore: checks which baseline docs already exist and ONLY
 * inserts missing baseline artworks/settings. Never overwrites admin-edited fields!
 */
export async function seedStudioCatalogInFirestore(
  _adminUid: string
): Promise<{ restoredProducts: string[]; restoredSettings: boolean }> {
  const path = 'products';
  try {
    const existingProdsSnap = await getDocs(query(collection(db, 'products'), limit(50)));
    const existingIds = new Set(existingProdsSnap.docs.map((d) => d.id));
    const settingsSnap = await getDoc(doc(db, 'siteSettings', 'launchOffer'));

    const batch = writeBatch(db);
    const restoredProducts: string[] = [];

    for (const p of INITIAL_PRODUCTS) {
      if (!existingIds.has(p.id)) {
        batch.set(doc(db, 'products', p.id), {
          ...p,
          updatedAt: serverTimestamp(),
        });
        restoredProducts.push(p.title);
      }
    }

    let restoredSettings = false;
    if (!settingsSnap.exists()) {
      batch.set(doc(db, 'siteSettings', 'launchOffer'), {
        ...DEFAULT_SITE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      restoredSettings = true;
    }

    if (restoredProducts.length > 0 || restoredSettings) {
      await batch.commit();
    }

    return { restoredProducts, restoredSettings };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Restores a deleted or baseline product verbatim without disturbing any other product.
 */
export async function restoreProductAdmin(product: Omit<Product, 'updatedAt'>): Promise<void> {
  const id = sanitizeId(product.id);
  const path = `products/${id}`;
  try {
    await setDoc(doc(db, 'products', id), {
      id,
      title: clampStr(product.title, 100),
      subtitle: clampStr(product.subtitle, 160),
      collection: product.collection,
      description: clampStr(product.description, 1000),
      dimensions: clampStr(product.dimensions, 60),
      medium: clampStr(product.medium, 160),
      imageUrl: clampStr(product.imageUrl, 500),
      basePrice: Math.max(1, Math.round(product.basePrice)),
      currentPrice: Math.max(1, Math.round(product.currentPrice)),
      maxEditions: Math.max(0, Math.min(100, Math.round(product.maxEditions))),
      soldEditions: Math.max(0, Math.min(100, Math.round(product.soldEditions))),
      available: Boolean(product.available),
      launchOfferEligible: Boolean(product.launchOfferEligible),
      sortOrder: Math.max(0, Math.min(1000, Math.round(product.sortOrder))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertProductAdmin(
  product: Omit<Product, 'updatedAt'>,
  adminUid: string,
  previousPrice?: number
): Promise<void> {
  const id = sanitizeId(product.id);
  const path = `products/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', id), {
      id,
      title: clampStr(product.title, 100),
      subtitle: clampStr(product.subtitle, 160),
      collection: product.collection,
      description: clampStr(product.description, 1000),
      dimensions: clampStr(product.dimensions, 60),
      medium: clampStr(product.medium, 160),
      imageUrl: clampStr(product.imageUrl, 500),
      basePrice: Math.max(1, Math.round(product.basePrice)),
      currentPrice: Math.max(1, Math.round(product.currentPrice)),
      maxEditions: Math.max(0, Math.min(100, Math.round(product.maxEditions))),
      soldEditions: Math.max(0, Math.min(100, Math.round(product.soldEditions))),
      available: Boolean(product.available),
      launchOfferEligible: Boolean(product.launchOfferEligible),
      sortOrder: Math.max(0, Math.min(1000, Math.round(product.sortOrder))),
      updatedAt: serverTimestamp(),
    });

    if (typeof previousPrice === 'number' && previousPrice !== Math.round(product.currentPrice)) {
      const histId = sanitizeId(`hist-${id}-${Date.now()}`);
      batch.set(doc(db, 'pricingHistory', histId), {
        id: histId,
        productId: id,
        productTitle: clampStr(product.title, 100),
        editionNumber: product.soldEditions,
        previousPrice: Math.round(previousPrice),
        newPrice: Math.round(product.currentPrice),
        reason: 'admin_adjustment',
        orderId: '',
        recordedBy: sanitizeId(adminUid),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  const id = sanitizeId(productId);
  const path = `products/${id}`;
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function confirmLimitedEditionSaleAdmin(params: {
  product: Product;
  collectorName: string;
  orderId?: string;
  adminUid: string;
  escalationPercent?: number;
  autoIssueCertificate?: boolean;
}): Promise<{ serialNumber: string; nextPrice: number; newSoldCount: number }> {
  const {
    product,
    collectorName,
    orderId,
    adminUid,
    escalationPercent = 25,
    autoIssueCertificate = true,
  } = params;
  if (product.collection !== 'limited') {
    throw new Error('Only Limited Editions can execute edition price escalation.');
  }
  if (product.soldEditions >= product.maxEditions) {
    throw new Error('All editions for this artwork have already been claimed.');
  }

  const newSoldCount = product.soldEditions + 1;
  const previousPrice = product.currentPrice;
  const isFinalEdition = newSoldCount >= product.maxEditions;
  const safePercent = Math.max(0, Math.min(100, escalationPercent));
  const nextPrice = isFinalEdition
    ? previousPrice
    : safePercent === 25
    ? calculateNextEditionPrice(previousPrice)
    : Math.max(1, Math.round(previousPrice * (1 + safePercent / 100)));

  const serialNumber = autoIssueCertificate ? generateCertificateSerial(product.id, newSoldCount) : '';
  const verificationHash = autoIssueCertificate
    ? generateVerificationHash(serialNumber, product.id, newSoldCount)
    : '';
  const histId = sanitizeId(`hist-${product.id}-ed${newSoldCount}-${Date.now()}`);
  const cleanOrderId = orderId ? sanitizeId(orderId) : '';

  const path = `products/${product.id}`;
  try {
    const batch = writeBatch(db);

    batch.update(doc(db, 'products', product.id), {
      soldEditions: newSoldCount,
      currentPrice: nextPrice,
      available: !isFinalEdition,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'pricingHistory', histId), {
      id: histId,
      productId: product.id,
      productTitle: clampStr(product.title, 100),
      editionNumber: newSoldCount,
      previousPrice,
      newPrice: nextPrice,
      reason: safePercent === 25 ? 'sale_escalation_25pct' : 'admin_adjustment',
      orderId: cleanOrderId,
      recordedBy: sanitizeId(adminUid),
      createdAt: serverTimestamp(),
    });

    if (autoIssueCertificate && serialNumber) {
      batch.set(doc(db, 'certificates', serialNumber), {
        id: serialNumber,
        serialNumber,
        productId: product.id,
        productTitle: clampStr(product.title, 100),
        editionNumber: newSoldCount,
        maxEditions: product.maxEditions,
        collectorName: clampStr(collectorName || 'Private Collector', 100),
        orderId: cleanOrderId,
        verificationHash,
        dimensions: clampStr(product.dimensions, 60),
        medium: clampStr(product.medium, 160),
        status: 'valid',
        issuedAt: serverTimestamp(),
      });
    }

    if (cleanOrderId) {
      batch.update(doc(db, 'orders', cleanOrderId), {
        status: 'confirmed',
        certificateId: serialNumber,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { serialNumber, nextPrice, newSoldCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOrderStatusAdmin(
  orderId: string,
  status: OrderStatus,
  certificateId = '',
  options?: { paymentStatus?: PaymentStatus; markPaidNow?: boolean; reviewReceived?: boolean }
): Promise<void> {
  const id = sanitizeId(orderId);
  const path = `orders/${id}`;
  try {
    const payload: Record<string, unknown> = {
      status,
      certificateId: clampStr(certificateId, 64),
      updatedAt: serverTimestamp(),
    };
    if (options?.paymentStatus) {
      payload.paymentStatus = options.paymentStatus;
      if (options.paymentStatus === 'paid') {
        if (options.markPaidNow !== false) {
          payload.paidAt = serverTimestamp();
        }
      } else {
        payload.paidAt = null;
      }
    }
    if (typeof options?.reviewReceived === 'boolean') {
      payload.reviewReceived = options.reviewReceived;
      payload.reviewReceivedAt = options.reviewReceived ? serverTimestamp() : null;
    }
    await updateDoc(doc(db, 'orders', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleOrderReviewReceivedAdmin(
  orderId: string,
  reviewReceived: boolean
): Promise<void> {
  const id = sanitizeId(orderId);
  const path = `orders/${id}`;
  try {
    await updateDoc(doc(db, 'orders', id), {
      reviewReceived,
      reviewReceivedAt: reviewReceived ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Fast single-document order delete (~100ms, zero chunk download).
 * Used for instant optimistic deletion while keeping photoChunks alive
 * briefly during the 10-second Undo window.
 */
export async function deleteOrderDocOnlyAdmin(orderId: string): Promise<void> {
  const id = sanitizeId(orderId);
  const path = `orders/${id}`;
  try {
    await deleteDoc(doc(db, 'orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Deletes an order's photoChunks subdocuments in a single batch.
 * When photoChunkCount is known, skips getDocs completely so zero base64
 * image bytes are downloaded just to remove them.
 */
export async function deleteOrderPhotoChunksAdmin(
  orderId: string,
  photoChunkCount?: number
): Promise<void> {
  const id = sanitizeId(orderId);
  const path = `orders/${id}/photoChunks`;
  try {
    if (typeof photoChunkCount === 'number' && photoChunkCount > 0) {
      const count = Math.min(MAX_PHOTO_CHUNKS, Math.round(photoChunkCount));
      const batch = writeBatch(db);
      for (let i = 0; i < count; i += 1) {
        batch.delete(doc(db, 'orders', id, 'photoChunks', String(i)));
      }
      await batch.commit();
      return;
    }

    const chunksSnap = await getDocs(
      query(collection(db, 'orders', id, 'photoChunks'), limit(MAX_PHOTO_CHUNKS))
    );
    if (!chunksSnap.empty) {
      const batch = writeBatch(db);
      for (const chunkDoc of chunksSnap.docs) {
        batch.delete(chunkDoc.ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteOrderAdmin(
  orderId: string,
  options?: { hasReferencePhoto?: boolean; photoChunkCount?: number }
): Promise<void> {
  const id = sanitizeId(orderId);
  const path = `orders/${id}`;
  try {
    if (options?.hasReferencePhoto === false) {
      await deleteDoc(doc(db, 'orders', id));
      return;
    }

    if (typeof options?.photoChunkCount === 'number' && options.photoChunkCount > 0) {
      const count = Math.min(MAX_PHOTO_CHUNKS, Math.round(options.photoChunkCount));
      const batch = writeBatch(db);
      for (let i = 0; i < count; i += 1) {
        batch.delete(doc(db, 'orders', id, 'photoChunks', String(i)));
      }
      batch.delete(doc(db, 'orders', id));
      await batch.commit();
      return;
    }

    // Fallback when chunk count is unknown: delete chunks + parent doc in one batch
    const chunksSnap = await getDocs(
      query(collection(db, 'orders', id, 'photoChunks'), limit(MAX_PHOTO_CHUNKS))
    );
    const batch = writeBatch(db);
    for (const chunkDoc of chunksSnap.docs) {
      batch.delete(chunkDoc.ref);
    }
    batch.delete(doc(db, 'orders', id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Restores a recently deleted order (plus cached reference photo chunks when available)
 * when an admin clicks Undo. Requires admin role in firestore.rules.
 */
export async function restoreOrderAdmin(
  order: Order,
  photo?: { dataUrl: string; fileName: string; mimeType: string } | null
): Promise<void> {
  const id = sanitizeId(order.id);
  const path = `orders/${id}`;
  try {
    const chunks = photo?.dataUrl ? chunkDataUrl(photo.dataUrl, PHOTO_CHUNK_SIZE) : [];
    const preserveExistingPhoto = chunks.length === 0 && Boolean(order.hasReferencePhoto);
    const hasPhoto = chunks.length > 0 || preserveExistingPhoto;
    const chunkCount =
      chunks.length > 0
        ? chunks.length
        : preserveExistingPhoto
          ? Math.max(0, Math.min(MAX_PHOTO_CHUNKS, Math.round(order.photoChunkCount || 0)))
          : 0;
    const mimeType = hasPhoto
      ? clampStr(photo?.mimeType || order.photoMimeType || 'image/jpeg', 64)
      : '';
    const orderPayload: Record<string, unknown> = {
      id,
      userId: sanitizeId(order.userId || 'guest'),
      customerName: clampStr(order.customerName, 100),
      customerEmail: clampStr(order.customerEmail || '', 160),
      customerPhone: clampStr(order.customerPhone, 32),
      shippingAddress: clampStr(order.shippingAddress, 400),
      orderType: order.orderType,
      productId: clampStr(order.productId, 64) || 'custom-artwork',
      productTitle: clampStr(order.productTitle, 120),
      quantity: Math.min(20, Math.max(1, Math.round(order.quantity || 1))),
      customSize: clampStr(order.customSize || '', 40),
      customFinish: clampStr(order.customFinish || '', 40),
      customLighting: clampStr(order.customLighting || '', 40),
      customNotes: clampStr(order.customNotes || '', 400),
      customImageRef: clampStr(order.customImageRef || '', 200),
      unitPrice: Math.max(1, Math.round(order.unitPrice || 1)),
      discountAmount: Math.max(0, Math.round(order.discountAmount || 0)),
      totalPrice: Math.max(0, Math.round(order.totalPrice || 0)),
      launchOfferApplied: Boolean(order.launchOfferApplied),
      status: order.status,
      certificateId: clampStr(order.certificateId || '', 64),
      whatsappDispatched: Boolean(order.whatsappDispatched),
      hasReferencePhoto: hasPhoto,
      photoChunkCount: chunkCount,
      photoMimeType: mimeType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof order.productPrice === 'number') {
      orderPayload.productPrice = Math.max(0, Math.round(order.productPrice));
    }
    if (order.shippingCharge === null || typeof order.shippingCharge === 'number') {
      orderPayload.shippingCharge =
        order.shippingCharge === null ? null : Math.max(0, Math.round(order.shippingCharge));
    }
    if (order.shippingZoneLabel === null || typeof order.shippingZoneLabel === 'string') {
      orderPayload.shippingZoneLabel =
        order.shippingZoneLabel === null ? null : clampStr(order.shippingZoneLabel, 80);
    }
    if (typeof order.pinCode === 'string') orderPayload.pinCode = clampStr(order.pinCode, 12);
    if (typeof order.city === 'string') orderPayload.city = clampStr(order.city, 80);
    if (typeof order.state === 'string') orderPayload.state = clampStr(order.state, 80);
    if (typeof order.completeAddress === 'string') {
      orderPayload.completeAddress = clampStr(order.completeAddress, 320);
    }
    if (order.paymentStatus === 'paid' || order.paymentStatus === 'pending') {
      orderPayload.paymentStatus = order.paymentStatus;
      orderPayload.paidAt = order.paymentStatus === 'paid' ? serverTimestamp() : null;
    }
    if (typeof order.reviewReceived === 'boolean') {
      orderPayload.reviewReceived = order.reviewReceived;
      orderPayload.reviewReceivedAt = order.reviewReceived ? serverTimestamp() : null;
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', id), orderPayload);
    for (let i = 0; i < chunks.length && i < MAX_PHOTO_CHUNKS; i += 1) {
      batch.set(doc(db, 'orders', id, 'photoChunks', String(i)), {
        chunkIndex: i,
        totalChunks: chunks.length,
        mimeType: clampStr(photo?.mimeType || 'image/jpeg', 64),
        fileName: clampStr(photo?.fileName || 'reference-photo.jpg', 120),
        data: chunks[i],
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSiteSettingsAdmin(settings: Omit<SiteSettings, 'updatedAt'>): Promise<void> {
  const path = 'siteSettings/launchOffer';
  try {
    const mode: OrderHandlingMode =
      settings.orderHandlingMode === 'whatsapp_only' || settings.orderHandlingMode === 'registry_only'
        ? settings.orderHandlingMode
        : 'both';
    await setDoc(doc(db, 'siteSettings', 'launchOffer'), {
      id: 'launchOffer',
      launchOfferActive: Boolean(settings.launchOfferActive),
      launchOfferPrice: Math.max(0, Math.min(100000, Math.round(settings.launchOfferPrice))),
      launchOfferCode: clampStr(settings.launchOfferCode, 32).toUpperCase(),
      launchOfferTitle: clampStr(settings.launchOfferTitle, 120),
      launchOfferSlotsRemaining: Math.max(0, Math.min(10000, Math.round(settings.launchOfferSlotsRemaining))),
      whatsappNumber: clampStr(settings.whatsappNumber, 24),
      enableLimitedEditions: settings.enableLimitedEditions !== false,
      enableCustomStudio: settings.enableCustomStudio !== false,
      enableCollectorsList: settings.enableCollectorsList !== false,
      enableCertificates: settings.enableCertificates !== false,
      enableFogIntro: settings.enableFogIntro !== false,
      orderHandlingMode: mode,
      editionEscalationPercent: Math.max(0, Math.min(100, Math.round(settings.editionEscalationPercent ?? 25))),
      autoIssueCertificate: settings.autoIssueCertificate !== false,
      maintenanceBanner: clampStr(settings.maintenanceBanner || '', 200),
      shippingRates: normalizeShippingRates(settings.shippingRates),
      content: normalizeSiteContent(settings.content),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAdminsList(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        role: 'admin',
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCoAdmin(uid: string, email: string): Promise<void> {
  const cleanUid = sanitizeId(uid.trim());
  const cleanEmail = clampStr(email, 160).toLowerCase();
  if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
    throw new Error('Please provide a valid Google account email.');
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      role: 'admin',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeCoAdmin(uid: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleCertificateStatusAdmin(
  serialNumber: string,
  nextStatus: 'valid' | 'revoked'
): Promise<void> {
  const id = sanitizeId(serialNumber);
  const path = `certificates/${id}`;
  try {
    await updateDoc(doc(db, 'certificates', id), {
      status: nextStatus,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function subscribeCollectorEmail(
  email: string,
  name = '',
  source = 'collectors_list'
): Promise<string> {
  const cleanEmail = clampStr(email, 160).toLowerCase();
  const cleanName = clampStr(name, 100);
  const cleanSource = clampStr(source, 40) || 'collectors_list';
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  const collectorId = sanitizeId(`col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const path = `collectors/${collectorId}`;
  try {
    await setDoc(doc(db, 'collectors', collectorId), {
      id: collectorId,
      email: cleanEmail,
      name: cleanName,
      source: cleanSource,
      createdAt: serverTimestamp(),
    });
    return collectorId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCollectorsAdmin(): Promise<CollectorSubscriber[]> {
  const path = 'collectors';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        email: String(data.email || ''),
        name: String(data.name || ''),
        source: String(data.source || 'collectors_list'),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCollectorAdmin(collectorId: string): Promise<void> {
  const id = sanitizeId(collectorId);
  const path = `collectors/${id}`;
  try {
    await deleteDoc(doc(db, 'collectors', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
