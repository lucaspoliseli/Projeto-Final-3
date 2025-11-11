// src/utils/reconcile.js
export function reconcileForEmail(email) {
  if (!email) return;
  const obras = JSON.parse(localStorage.getItem('obras') || '[]');
  const users = JSON.parse(localStorage.getItem('users') || '[]');

  const prop = users.find(u =>
    (u.email || '').toLowerCase() === email.toLowerCase() &&
    (u.funcao || '').toLowerCase() === 'proprietario'
  );
  if (!prop) return;

  let mudou = false;
  for (const o of obras) {
    // se ainda não tem vínculo, mas o email bate, vincula agora
    if (!o.proprietarioId && (o.proprietarioEmail || '').toLowerCase() === email.toLowerCase()) {
      o.proprietarioId = prop.id;
      // flag opcional para UX
      if (o.proprietarioPendente) delete o.proprietarioPendente;
      mudou = true;
    }
  }
  if (mudou) localStorage.setItem('obras', JSON.stringify(obras));
}

export function reconcileAll() {
  const obras = JSON.parse(localStorage.getItem('obras') || '[]');
  const users = JSON.parse(localStorage.getItem('users') || '[]');

  const mapa = new Map(
    users
      .filter(u => (u.funcao || '').toLowerCase() === 'proprietario')
      .map(u => [u.email.toLowerCase(), u.id])
  );

  let mudou = false;
  for (const o of obras) {
    if (!o.proprietarioId && o.proprietarioEmail) {
      const id = mapa.get(o.proprietarioEmail.toLowerCase());
      if (id) {
        o.proprietarioId = id;
        if (o.proprietarioPendente) delete o.proprietarioPendente;
        mudou = true;
      }
    }
  }
  if (mudou) localStorage.setItem('obras', JSON.stringify(obras));
}
