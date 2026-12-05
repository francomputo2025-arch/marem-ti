// MAREM TI 1.3 - API PILOTO UNIFICADO
const MT_PILOT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwoph_l3F5z0C-ygtWDfKyXLerOUUhTwiQRTMAd_sULpSmiYarIGOkQzmsAzIGqSnv3/exec';

async function mtHttpBridge(bridge, action, args) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(MT_PILOT_ENDPOINT)) {
    throw new Error('Piloto sin configurar.');
  }
  const response = await fetch(MT_PILOT_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ bridge, action, args }),
    credentials: 'omit',
    redirect: 'follow',
    cache: 'no-store'
  });
  if (!response.ok) throw new Error('Error de conexión con el piloto.');
  const data = await response.json();
  if (data.version !== '1.3-piloto') throw new Error('API incorrecta.');
  if (!data.ok) throw new Error(data.error || 'Operación no disponible en el piloto.');
  return data.data;
}
