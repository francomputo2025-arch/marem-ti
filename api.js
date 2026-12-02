/**
 * MAREM TI - Cliente API PWA
 * Comunicación con Google Apps Script.
 */

'use strict';

const MAREM_API = Object.freeze({

  URL: 'https://script.google.com/macros/s/AKfycbzE1QHETG17r7Pq52u-3B0YeKPC7rtSPO_3OQwR6SvmpZSHgEuptcC-CFjQm6rx850_/exec',

  ENABLED: false,

  async request(accion, ...args) {

    if (!this.ENABLED && accion !== 'ping') {
      throw new Error('Acceso en preparación.');
    }

    const response = await fetch(this.URL, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'text/plain;charset=UTF-8'
      },
      body: JSON.stringify({
        accion: accion,
        args: args
      }),
      cache: 'no-store',
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error('Error de conexión: ' + response.status);
    }

    const result = await response.json();

    if (!result.ok) {
      throw new Error(
        result.error || 'No se pudo completar la operación.'
      );
    }

    return accion === 'ping' ? result : result.data;
  }

});
