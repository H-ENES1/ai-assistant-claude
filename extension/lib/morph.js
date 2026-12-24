// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Var olan öğeleri koruyarak içerik günceller. İçeriği baştan yazmak odağı, açık seçim listesini, kaydırmayı, metin
// seçimini ve süren geçişleri siler, ekran okuyucuya da her şeyi yeniden okutur. Burada değişmeyen hiçbir şeye dokunulmaz;
// değişen sayı aynı öğede kaldığı için nokta satırları eski değerinden yenisine yumuşak geçer.
export function morph(el, next) {
  const old = [...el.childNodes], list = [...next.childNodes];
  list.forEach((y, i) => {
    const x = old[i];
    if (!x) { el.append(y); return; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.dataset?.k ?? "") !== (y.dataset?.k ?? "")) { x.replaceWith(y); return; }
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    for (const a of x.getAttributeNames()) if (!y.hasAttribute(a)) x.removeAttribute(a);
    for (const a of y.getAttributeNames()) {
      if (x.getAttribute(a) === y.getAttribute(a)) continue;
      // style niteliğini metin olarak yazmak eklenti sayfalarının CSP'sine takılır (style-src 'self') ve sessizce yok sayılır
      if (a === "style") x.style.cssText = y.style.cssText; else x.setAttribute(a, y.getAttribute(a));
    }
    morph(x, y);
  });
  for (let i = list.length; i < old.length; i++) old[i].remove();
}
