/** Página do caso: confere o login e liga a tela do caso (motor.js, a mesma do app atual). */
import './caso.css';
import { usuarioAtual } from './firebase.js';
import './servidor.js';

(async () => {
  const u = await usuarioAtual();
  if (!u) { location.replace('./?volta=' + encodeURIComponent(location.pathname + location.search)); return; }
  await import('./motor.js');
})();
