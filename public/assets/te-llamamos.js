(function () {
  'use strict';

  var PANEL = 'https://panel.neutralb.es';
  var DOMINIO = 'estetica-madrid.es';
  var CLAVE_RECAPTCHA = '6LeU-ZYqAAAAAE8ck3nr_Mois--ysfTDlh9YwAON';
  var ventana, form, aviso, boton, ultimoFoco;

  function evento(nombre) {
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: nombre, lead: { metodo: 'te_llamamos', web: DOMINIO, pagina: location.pathname } });
    } catch (e) {}
  }

  function cargarRecaptcha() {
    if (window.grecaptcha || document.querySelector('script[src*="recaptcha/api.js"]')) return;
    var s = document.createElement('script');
    s.src = 'https://www.google.com/recaptcha/api.js?render=' + CLAVE_RECAPTCHA;
    s.async = true;
    document.head.appendChild(s);
  }

  function token() {
    return new Promise(function (ok) {
      if (!window.grecaptcha || !window.grecaptcha.execute) return ok('');
      var listo = false;
      setTimeout(function () { if (!listo) ok(''); }, 4000);
      window.grecaptcha.ready(function () {
        window.grecaptcha.execute(CLAVE_RECAPTCHA, { action: 'te_llamamos' })
          .then(function (t) { listo = true; ok(t); })
          .catch(function () { listo = true; ok(''); });
      });
    });
  }

  // Misma regla que el servidor (telefonoFalso.ts): mejor avisar antes de enviar.
  function telefonoFalso(tel) {
    var todo = String(tel || '').replace(/\D/g, '');
    var n = todo.replace(/^(0034|34)(?=\d{9}$)/, '');
    if (n.length !== 9) return true;
    if (!/^[6789]/.test(n)) return true;
    return /^(\d)\1+$/.test(n) || /(\d)\1{6}/.test(n);
  }

  function construir() {
    ventana = document.createElement('div');
    ventana.className = 'tl-capa';
    ventana.hidden = true;
    ventana.innerHTML =
      '<div class="tl-caja" role="dialog" aria-modal="true" aria-labelledby="tl-titulo">' +
        '<button type="button" class="tl-cerrar" aria-label="Cerrar">&times;</button>' +
        '<p class="tl-eyebrow">Sin compromiso</p>' +
        '<h2 id="tl-titulo" class="tl-titulo">Te llamamos</h2>' +
        '<p class="tl-intro">Déjanos tu nombre y tu teléfono y te llamamos para resolver tus dudas o darte cita. De lunes a viernes, de 10:00 a 20:00.</p>' +
        '<form novalidate action="' + PANEL + '/api/leads/website" method="post">' +
          '<label class="tl-c"><span>Nombre</span><input name="nombre" autocomplete="name" required minlength="2" maxlength="120"></label>' +
          '<label class="tl-c"><span>Teléfono</span><input name="telefono" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20"></label>' +
          '<label class="tl-c"><span>¿Cuándo te viene bien?</span><select name="cuando">' +
            '<option>Lo antes posible</option><option>Por la mañana (10:00-14:00)</option><option>Por la tarde (16:00-20:00)</option>' +
          '</select></label>' +
          '<label class="tl-c"><span>¿Qué te interesa? <em>(opcional)</em></span><input name="interes" maxlength="200" placeholder="Maderoterapia, cejas, un masaje…"></label>' +
          '<input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="tl-hp">' +
          '<label class="tl-priv"><input type="checkbox" name="privacidad" required> <span>He leído y acepto la <a href="/privacidad/" target="_blank" rel="noopener">política de privacidad</a> y que me contactéis para responder a esta solicitud, incluido el tratamiento de mis datos por proveedores externos de inteligencia artificial.</span></label>' +
          '<button type="submit" class="btn btn-primary tl-enviar">Que me llamen</button>' +
          '<p class="tl-aviso" role="status" aria-live="polite"></p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(ventana);
    form = ventana.querySelector('form');
    aviso = ventana.querySelector('.tl-aviso');
    boton = ventana.querySelector('.tl-enviar');

    ventana.addEventListener('click', function (e) {
      if (e.target === ventana || e.target.closest('.tl-cerrar')) cerrar();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !ventana.hidden) cerrar();
    });
    form.addEventListener('submit', enviar);
  }

  function decir(texto, error) {
    aviso.textContent = texto;
    aviso.className = 'tl-aviso' + (error ? ' tl-mal' : '');
  }

  function abrir() {
    if (!ventana) construir();
    cargarRecaptcha();
    ultimoFoco = document.activeElement;
    ventana.hidden = false;
    document.documentElement.classList.add('tl-abierta');
    var primero = form.querySelector('[name="nombre"]');
    if (primero && !form.__enviado) primero.focus();
    evento('te_llamamos_abrir');
  }

  function cerrar() {
    ventana.hidden = true;
    document.documentElement.classList.remove('tl-abierta');
    if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus();
  }

  function enviar(e) {
    e.preventDefault();
    if (form.__enviando) return;
    var v = function (n) { return (form.elements[n].value || '').trim(); };
    if (v('nombre').length < 2) { decir('Escribe tu nombre.', true); form.elements.nombre.focus(); return; }
    if (telefonoFalso(v('telefono'))) { decir('Escribe un teléfono de 9 cifras en el que podamos llamarte.', true); form.elements.telefono.focus(); return; }
    if (!form.elements.privacidad.checked) { decir('Para llamarte necesitamos que aceptes la política de privacidad.', true); return; }

    form.__enviando = true;
    boton.disabled = true;
    boton.setAttribute('data-disabled-reason', 'Enviando tu solicitud');
    decir('Enviando…', false);

    var mensaje = 'Solicitud de llamada desde el botón «Te llamamos».\nCuándo llamar: ' + v('cuando') +
      (v('interes') ? '\nLe interesa: ' + v('interes') : '');

    token().then(function (rc) {
      return fetch(PANEL + '/api/leads/website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: DOMINIO,
          name: v('nombre'),
          phone: v('telefono'),
          message: mensaje,
          city: 'Madrid',
          province: 'Madrid',
          source: 'web_form',
          page: location.pathname,
          hp: v('website'),
          recaptcha_token: rc
        })
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || '');
        form.__enviado = true;
        form.reset();
        form.querySelectorAll('.tl-c,.tl-priv').forEach(function (el) { el.hidden = true; });
        boton.hidden = true;
        decir('¡Recibido! Te llamamos en el horario que nos has dicho.', false);
        evento('generate_lead');
        if (typeof window.gtag === 'function') window.gtag('event', 'generate_lead', { metodo: 'te_llamamos' });
      });
    }).catch(function (err) {
      decir((err && err.message ? err.message + ' ' : 'No hemos podido enviar la solicitud. ') + 'Si sigue fallando, usa el formulario de contacto.', true);
      form.__enviando = false;
      boton.disabled = false;
      boton.removeAttribute('data-disabled-reason');
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-te-llamamos]');
    if (!b) return;
    e.preventDefault();
    abrir();
  });

  if (!document.querySelector('.tl-flotante')) {
    var f = document.createElement('button');
    f.type = 'button';
    f.className = 'tl-flotante';
    f.setAttribute('data-te-llamamos', '');
    f.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" fill="currentColor"/></svg><span>Te llamamos</span>';
    document.body.appendChild(f);
  }
})();
