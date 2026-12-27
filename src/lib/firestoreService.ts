import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { DEFAULT_CONTACT_EMAIL } from './constants';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { SiteSettings } from '../types';

export function defaultSettings(): SiteSettings {
  return {
    contactEmail: DEFAULT_CONTACT_EMAIL,
    gaMeasurementId: '',
    searchConsoleCode: '',
    updatedAt: null,
    updatedBy: '',
  };
}

export async function fetchPublicSettings(): Promise<SiteSettings> {
  const path = 'settings/public';
  try {
    const snap = await getDoc(doc(db, 'settings', 'public'));
    if (!snap.exists()) return defaultSettings();
    const d = snap.data();
    return {
      contactEmail: typeof d.contactEmail === 'string' ? d.contactEmail : DEFAULT_CONTACT_EMAIL,
      gaMeasurementId: typeof d.gaMeasurementId === 'string' ? d.gaMeasurementId : '',
      searchConsoleCode: typeof d.searchConsoleCode === 'string' ? d.searchConsoleCode : '',
      updatedAt: (d.updatedAt as Timestamp) ?? null,
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSettings(input: {
  contactEmail: string;
  gaMeasurementId: string;
  searchConsoleCode: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('يجب تسجيل الدخول بحساب الإدارة أولاً.');
  const path = 'settings/public';
  try {
    const ref = doc(db, 'settings', 'public');
    const existingSnap = await getDoc(ref);
    const payload: Record<string, unknown> = {
      contactEmail: input.contactEmail.trim().slice(0, 160) || DEFAULT_CONTACT_EMAIL,
      gaMeasurementId: input.gaMeasurementId.trim().slice(0, 40),
      searchConsoleCode: input.searchConsoleCode.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
      updatedBy: uid.slice(0, 128),
    };
    if (existingSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
