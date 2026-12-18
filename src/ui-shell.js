/**
 * ui-shell.js — UI partilhada (Pessoa B)
 * Botão de ecrã inteiro do HUD. Substitui o botão do A-Frame, que põe em ecrã inteiro só o canvas e
 * fazia desaparecer toda a interface 2D (perguntas, HUD, avisos).
 * Emite: — · Consome: —
 */
const button = document.getElementById('hud-fullscreen');
const root = document.documentElement;

if (button && document.fullscreenEnabled) {
  button.hidden = false;
  button.addEventListener('click', () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
    change.catch(() => {}); // recusado pelo browser: o botão fica como estava
  });
  document.addEventListener('fullscreenchange', () => {
    const active = Boolean(document.fullscreenElement);
    button.setAttribute('aria-label', active ? 'Sair do ecrã inteiro' : 'Ecrã inteiro');
    button.title = button.getAttribute('aria-label');
    button.classList.toggle('is-active', active);
  });
}
