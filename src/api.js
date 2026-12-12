// Talks to the Google Apps Script web app attached to your sheet.
// POSTs use Content-Type text/plain so the browser skips the CORS preflight
// (Apps Script web apps do not answer OPTIONS requests).

const KEY_URL = 'orders.scriptUrl';
const KEY_TOKEN = 'orders.token';

export const getConfig = () => ({
  url: localStorage.getItem(KEY_URL) || import.meta.env.VITE_SCRIPT_URL || '',
  token: localStorage.getItem(KEY_TOKEN) || import.meta.env.VITE_TOKEN || '',
});

export const saveConfig = ({ url, token }) => {
  localStorage.setItem(KEY_URL, url.trim());
  localStorage.setItem(KEY_TOKEN, token.trim());
};

export const clearConfig = () => {
  localStorage.removeItem(KEY_URL);
  localStorage.removeItem(KEY_TOKEN);
};

async function parse(res) {
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Unexpected response. Check the Web App URL and that access is set to "Anyone".');
  }
  if (!data.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// Returns { customers: [...], orders: [...] }
export async function listAll() {
  const { url, token } = getConfig();
  const res = await fetch(`${url}?action=list&token=${encodeURIComponent(token)}`);
  const data = await parse(res);
  if (!data.customers || !data.orders) {
    throw new Error('The sheet script is out of date. Paste the new Code.gs and deploy a new version.');
  }
  return { customers: data.customers, orders: data.orders };
}

async function post(body) {
  const { url, token } = getConfig();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...body, token }),
  });
  return parse(res);
}

// sheet is 'Customers' or 'Orders'
export const addRecord = (sheet, record) => post({ action: 'add', sheet, record }).then((d) => d.record);
export const updateRecord = (sheet, record) => post({ action: 'update', sheet, record }).then((d) => d.record);
export const deleteRecord = (sheet, id) => post({ action: 'delete', sheet, id });
