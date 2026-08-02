// Entrées de l'interface.
//
// Un seul type d'événement pour tous les boutons : `pointerdown`, qui couvre
// à la fois le doigt, la souris et le stylet. Écouter `touchstart` ET `click`
// déclenchait l'action DEUX fois sur mobile : une bascule s'ouvrait puis se
// refermait aussitôt, ce qui donnait l'impression que rien ne répondait.
const UI = (() => {

  // Action ponctuelle (bascule, validation, choix)
  function tap(el, fn) {
    if (!el) return;
    el.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      if (el.disabled) return;
      fn(e);
    });
    // Clavier : Entrée et Espace sur un élément focalisé
    el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(e); }
    });
  }

  // Bouton maintenu (casser, poser, sauter)
  function hold(el, on, off) {
    if (!el) return;
    let active = false;
    const start = e => {
      e.preventDefault();
      e.stopPropagation();
      if (active) return;
      active = true;
      on();                       // l'action d'abord : la capture ne doit
      try {                       // jamais pouvoir l'empêcher
        el.setPointerCapture?.(e.pointerId);
      } catch (err) { /* capture indisponible : sans conséquence */ }
    };
    const stop = () => { if (!active) return; active = false; off && off(); };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    el.addEventListener("pointerleave", stop);
    window.addEventListener("blur", stop);
  }

  return { tap, hold };
})();
