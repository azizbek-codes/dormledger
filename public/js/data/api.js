// Barcha ma’lumot ishlari shu obyekt orqali oʻtadi. Ichida ikki xil qism bor:
//   demo.js — localStorage’da, namuna ma’lumot bilan (?demo)
//   fire.js — Firebase (Auth + Firestore), haqiqiy ma’lumot
// Ikkalasi bir xil funksiyalarni beradi: onAuth, signIn, register, resetPassword, signOut, updateMe,
// watchPublic, savePublic, getStaff, watchStaff, saveStaff, adminHeal, createRequest, watchRequests,
// watchRequest, watchEvents, getPhotos, act, watchUsers, setUser, createInvite, watchInvites,
// revokeInvite, watchNotifs, markRead, audit.
import { FIREBASE, DEMO } from '../config.js';

export let api = null;

export async function initApi() {
  api = DEMO ? (await import('./demo.js')).createDemo() : (await import('./fire.js')).createFire(FIREBASE);
  (await import('./wrap.js')).wrapApi(api);
  return api;
}

// Taklif kodi: 8 belgi, oʻxshash harflarsiz (O/0, I/1 yoʻq). Koʻrinishi: ABCD-EF23
export function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(8));
  const s = [...b].map(x => A[x % A.length]).join('');
  return s.slice(0, 4) + '-' + s.slice(4);
}
export const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function hashCode(code) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sd|' + normCode(code)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export const DEFAULT_PUBLIC = {
  dormName: '', university: '', floors: 4, roomsPerFloor: 16, bedsPerRoom: 8,
  emergency: [], contacts: [],
};
