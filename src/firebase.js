/** Login com Google (Firebase Authentication). No computador, com VITE_EMULADOR=1, usa o emulador (contas de mentira). */
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, onAuthStateChanged, connectAuthEmulator, signOut } from 'firebase/auth';
import { config, dominioDica } from './firebase-config.js';

const EMULADOR = import.meta.env.VITE_EMULADOR === '1';
export const app = initializeApp(EMULADOR ? { apiKey: 'demo-key', authDomain: 'demo-english-app.firebaseapp.com', projectId: 'demo-english-app', storageBucket: 'demo-english-app.firebasestorage.app' } : config);
export const auth = getAuth(app);
if (EMULADOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  // Só no computador (emulador): entrar com uma conta de mentira sem a janela do Google, para testar.
  window.entrarTeste = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })));
}

export function entrar() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters(dominioDica ? { hd: dominioDica, prompt: 'select_account' } : { prompt: 'select_account' });
  return signInWithPopup(auth, p);
}

export function sair() { return signOut(auth); }

/** Espera o Firebase dizer quem está logado (ou null). */
export function usuarioAtual() {
  return new Promise((ok) => { const parar = onAuthStateChanged(auth, (u) => { parar(); ok(u); }); });
}
