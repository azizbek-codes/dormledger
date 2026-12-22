// Barcha ma’lumot ishlari shu obyekt orqali oʻtadi. Ichida ikki xil qism bor:
//   demo.js — localStorage’da, namuna ma’lumot bilan (?demo)
//   fire.js — Firebase (Auth + Firestore), haqiqiy ma’lumot
// Ikkalasi bir xil funksiyalarni beradi: onAuth, signIn, register, resetPassword, signOut, updateMe,
// watchPublic, savePublic, getStaff, watchStaff, saveStaff, adminHeal, createRequest, watchRequests,
// watchRequest, watchEvents, getPhotos, act, watchUsers, setUser, inviteInfo, acceptInvite,
// watchNotifs, markRead, audit.
import { FIREBASE, DEMO } from '../config.js';

export let api = null;

export async function initApi() {
  api = DEMO ? (await import('./demo.js')).createDemo() : (await import('./fire.js')).createFire(FIREBASE);
  (await import('./wrap.js')).wrapApi(api);
  return api;
}

export const DEFAULT_PUBLIC = {
  dormName: '', university: '', floors: 4, roomsPerFloor: 16, bedsPerRoom: 8,
  emergency: [], contacts: [],
};
